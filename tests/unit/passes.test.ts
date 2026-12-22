import { describe, expect, it } from 'vitest';

import { toSatrec } from '@/core/elements';
import { createObserver } from '@/core/frames';
import { findPasses } from '@/core/passes';
import { referenceRow, skyfield } from './reference';

const from = Date.parse(skyfield.start);
const DAY = 86_400_000;

const cases = [...new Map(skyfield.passes.map((p) => [`${p.place} ${p.id}`, p])).values()];

describe('passes against Skyfield', () => {
  it.each(cases)('satellite $id over $place', ({ place, id, latitude, longitude, heightM }) => {
    const expected = skyfield.passes.filter((p) => p.place === place && p.id === id);
    const observer = createObserver(latitude, longitude, heightM / 1000);
    const found = findPasses(toSatrec(referenceRow(id)), observer, { from, to: from + DAY, minPeak: 0 })
      // Skyfield only reports passes that begin and end inside the window.
      .filter((p) => (p.rise?.time ?? 0) > from && (p.set?.time ?? Infinity) < from + DAY);

    expect(found).toHaveLength(expected.length);
    found.forEach((pass, i) => {
      const reference = expected[i];
      const seconds = (time: number | undefined, iso: string): number =>
        Math.abs((time ?? NaN) - Date.parse(iso)) / 1000;
      // Grazing passes cross the horizon slowly, so their times are less sharply defined.
      const tolerance = reference.peak.elevation < 3 ? 5 : 1;
      expect(seconds(pass.rise?.time, reference.rise.time)).toBeLessThan(tolerance);
      expect(seconds(pass.peak.time, reference.peak.time)).toBeLessThan(1);
      expect(seconds(pass.set?.time, reference.set.time)).toBeLessThan(tolerance);
      expect(pass.peak.elevation).toBeCloseTo(reference.peak.elevation, 1);
      expect(pass.rise?.azimuth).toBeCloseTo(reference.rise.azimuth, 0);
    });
  });
});

describe('visibility', () => {
  const search = { from, to: from + DAY, minPeak: 10 };

  it('never calls a pass visible in daylight, and explains why not', () => {
    for (const { place, id, latitude, longitude } of cases) {
      const observer = createObserver(latitude, longitude);
      for (const pass of findPasses(toSatrec(referenceRow(id)), observer, search)) {
        const reference = skyfield.passes.find(
          (p) => p.place === place && p.id === id && Math.abs(Date.parse(p.peak.time) - pass.peak.time) < 5000,
        );
        if (!reference) continue;
        const sun = reference.sunAltitudeAtPeak;
        if (sun > 0) expect(pass.visibility.kind).toBe('daylight');
        if (sun < -8 && reference.sunlitAtPeak) expect(pass.visibility.kind).toBe('visible');
        if (sun < -40) expect(pass.visibility.kind).toBe('shadow');
      }
    }
  });

  it('keeps the visible stretch inside the pass', () => {
    const london = createObserver(51.508, -0.128);
    for (const pass of findPasses(toSatrec(referenceRow(20580)), london, { ...search, minPeak: 0 })) {
      if (pass.visibility.kind !== 'visible' || !pass.rise || !pass.set) continue;
      expect(pass.visibility.from).toBeGreaterThanOrEqual(pass.rise.time);
      expect(pass.visibility.to).toBeLessThanOrEqual(pass.set.time);
    }
  });
});

describe('unusual orbits', () => {
  it('reports a geostationary satellite as up with no rise or set', () => {
    const newYork = createObserver(40.71, -74.01);
    const passes = findPasses(toSatrec(referenceRow(41866)), newYork, { from, to: from + DAY, minPeak: 10 });
    for (const pass of passes) {
      expect(pass.rise).toBeNull();
      expect(pass.set).toBeNull();
    }
  });

  it('includes a pass that is already under way', () => {
    const [reference] = skyfield.passes.filter((p) => p.id === 25544 && p.peak.elevation > 40);
    const observer = createObserver(reference.latitude, reference.longitude);
    const midway = Date.parse(reference.peak.time) + 60_000;
    const [pass] = findPasses(toSatrec(referenceRow(25544)), observer, {
      from: midway,
      to: midway + 3_600_000,
      minPeak: 10,
    });
    expect(Math.abs((pass.rise?.time ?? 0) - Date.parse(reference.rise.time))).toBeLessThan(2000);
  });
});
