"""Rebuild the static files under public/ from their public-domain sources.

Needs `cwebp` and `ffmpeg` on the PATH. Usage:
    python3 scripts/build-static-assets.py <folder-with-downloads>

The folder must hold these files (sources and licences are in CREDITS.md):
    day.jpg       Blue Marble Next Generation, December, 5400x2700
    night.jpg     Black Marble 2016, greyscale, 13500x6750
    bsc.gz        heasarc_bsc5p.tdat.gz (Bright Star Catalogue)
    cities.json   ne_10m_populated_places_simple.geojson
"""

import gzip
import json
import subprocess
import sys
from pathlib import Path

SOURCE = Path(sys.argv[1])
PUBLIC = Path(__file__).resolve().parent.parent / "public"
FAINTEST_STAR = 6.0
SMALLEST_CITY = 100_000


def textures() -> None:
    out = PUBLIC / "earth"
    out.mkdir(parents=True, exist_ok=True)
    for name, quality in (("day", 78), ("night", 70)):
        for width in (2048, 4096):
            resized = SOURCE / f"{name}-{width}.png"
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", SOURCE / f"{name}.jpg",
                 "-vf", f"scale={width}:{width // 2}:flags=area", resized],
                check=True,
            )
            subprocess.run(
                ["cwebp", "-quiet", "-m", "6", "-q", str(quality), resized,
                 "-o", out / f"{name}-{width}.webp"],
                check=True,
            )


def stars() -> None:
    """Flat list of integers: right ascension, declination, magnitude, B-V, each x100."""
    rows = []
    in_data = False
    with gzip.open(SOURCE / "bsc.gz", "rt", errors="replace") as lines:
        for line in lines:
            if line.startswith("<"):
                in_data = line.startswith("<DATA>")
                continue
            if not in_data:
                continue
            f = line.rstrip("\n").split("|")
            if not (f[34] and f[11] and f[-4]):
                continue
            magnitude = float(f[-4])
            if magnitude <= FAINTEST_STAR:
                rows.append((magnitude, float(f[34]), float(f[11]), float(f[4] or 0.5)))
    rows.sort()
    flat = [round(v * 100) for mag, ra, dec, bv in rows for v in (ra, dec, mag, bv)]
    (PUBLIC / "data" / "stars.json").write_text(json.dumps(flat, separators=(",", ":")))
    print(len(rows), "stars")


def cities() -> None:
    """Largest first: name, ASCII name when different, country, latitude, longitude."""
    features = json.loads((SOURCE / "cities.json").read_text())["features"]
    places = [f["properties"] for f in features]
    places = [p for p in places if p["pop_max"] >= SMALLEST_CITY or p["adm0cap"]]
    places.sort(key=lambda p: -p["pop_max"])
    rows = [
        [p["name"], "" if p["nameascii"] == p["name"] else p["nameascii"], p["adm0name"],
         round(p["latitude"], 3), round(p["longitude"], 3)]
        for p in places
    ]
    text = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    (PUBLIC / "data" / "cities.json").write_text(text)
    print(len(rows), "cities")


(PUBLIC / "data").mkdir(parents=True, exist_ok=True)
textures()
stars()
cities()
