"""Generate reference values with Skyfield, an independent Python implementation.

    pip install skyfield
    python3 scripts/generate-reference.py

Writes tests/reference/skyfield.json. The orbital elements come from the committed
snapshot, so the TypeScript code and Skyfield start from exactly the same input.
Skyfield uses the JPL DE421 ephemeris for the Sun and the full IAU precession-nutation
and equation-of-equinoxes models, none of which our code shares.
"""

import csv
import gzip
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from skyfield.api import EarthSatellite, load, wgs84
from skyfield.framelib import itrs

ROOT = Path(__file__).resolve().parent.parent
SATELLITES = [25544, 20580, 28654, 37849, 48274, 40294, 41866]
PLACES = {"Hanoi": (21.028, 105.854, 16), "London": (51.508, -0.128, 11),
          "Sydney": (-33.869, 151.209, 40), "Tromso": (69.649, 18.956, 10)}
START = datetime(2026, 12, 22, 12, 0, 0, tzinfo=timezone.utc)

ts = load.timescale()
eph = load("de421.bsp")
sun, earth = eph["sun"], eph["earth"]


def iso(t):
    return t.utc_strftime("%Y-%m-%dT%H:%M:%SZ")


rows = {}
for name in ("active", "visual"):
    with gzip.open(ROOT / f"data/snapshot/{name}.csv.gz", "rt") as f:
        for row in csv.DictReader(f):
            rows[int(row["NORAD_CAT_ID"])] = row

satellites = {n: EarthSatellite.from_omm(ts, rows[n]) for n in SATELLITES if n in rows}

positions = []
for number, sat in satellites.items():
    for hours in (0, 0.37, 5.5, 23.9):
        t = ts.from_datetime(START + timedelta(hours=hours))
        at = sat.at(t)
        sub = wgs84.geographic_position_of(at)
        positions.append({
            "id": number, "time": t.utc_strftime("%Y-%m-%dT%H:%M:%S.%fZ")[:23] + "Z",
            "ecefKm": list(at.frame_xyz(itrs).km),
            "ecefVelocityKmS": list(at.frame_xyz_and_velocity(itrs)[1].km_per_s),
            "latitude": sub.latitude.degrees, "longitude": sub.longitude.degrees,
            "altitudeKm": sub.elevation.km, "sunlit": bool(at.is_sunlit(eph)),
        })

sun_altitudes = []
for place, (lat, lon, height) in PLACES.items():
    site = earth + wgs84.latlon(lat, lon, elevation_m=height)
    for hours in range(0, 24, 3):
        t = ts.from_datetime(START + timedelta(hours=hours))
        alt, az, _ = site.at(t).observe(sun).apparent().altaz()
        sun_altitudes.append({"place": place, "latitude": lat, "longitude": lon,
                              "time": iso(t), "altitude": alt.degrees, "azimuth": az.degrees})

passes = []
t0, t1 = ts.from_datetime(START), ts.from_datetime(START + timedelta(hours=24))
for place, (lat, lon, height) in PLACES.items():
    observer = wgs84.latlon(lat, lon, elevation_m=height)
    for number in (25544, 20580, 48274):
        sat = satellites[number]
        times, events = sat.find_events(observer, t0, t1, altitude_degrees=0.0)
        current = {}
        for t, event in zip(times, events):
            alt, az, distance = (sat - observer).at(t).altaz()
            point = {"time": t.utc_strftime("%Y-%m-%dT%H:%M:%S.%fZ")[:23] + "Z",
                     "azimuth": az.degrees, "elevation": alt.degrees}
            if event == 0:
                current = {"rise": point}
            elif event == 1 and current:
                if "peak" not in current or alt.degrees > current["peak"]["elevation"]:
                    current["peak"] = point
            elif event == 2 and "peak" in current:
                current["set"] = point
                mid = ts.from_datetime(datetime.fromisoformat(current["peak"]["time"][:-1] + "+00:00"))
                sun_alt = (earth + observer).at(mid).observe(sun).apparent().altaz()[0].degrees
                passes.append({"place": place, "latitude": lat, "longitude": lon, "heightM": height,
                               "id": number, **current,
                               "sunlitAtPeak": bool(sat.at(mid).is_sunlit(eph)),
                               "sunAltitudeAtPeak": sun_alt})
                current = {}

out = ROOT / "tests/reference/skyfield.json"
out.write_text(json.dumps({
    "generator": "Skyfield, DE421", "start": START.isoformat(),
    "elements": {n: rows[n] for n in satellites}, "positions": positions,
    "sun": sun_altitudes, "passes": passes}, indent=1))
print(len(positions), "positions", len(sun_altitudes), "sun", len(passes), "passes")
