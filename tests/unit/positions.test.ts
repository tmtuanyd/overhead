import { sgp4, twoline2satrec, type SatRec } from 'satellite.js';
import { describe, expect, it } from 'vitest';

import { toSatrec } from '@/core/elements';
import { createObserver, stateAt, toGeodetic } from '@/core/frames';
import { isSunlit, sunElevation } from '@/core/sun';
import { referenceRow, skyfield, verificationOutput, verificationTles } from './reference';

const longitudeGap = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

describe('SGP4 against the published verification vectors (Vallado et al., 2006)', () => {
  const satellites = new Map<number, SatRec>();
  const lines = verificationTles().split(/\r?\n/);
  lines.forEach((line, i) => {
    if (line.startsWith('1 ')) satellites.set(Number(line.slice(2, 7)), twoline2satrec(line, lines[i + 1]));
  });

  it('matches TEME positions to within a metre for every orbit regime', () => {
    let satrec: SatRec | undefined;
    let compared = 0;
    let worst = 0;
    for (const line of verificationOutput().split(/\r?\n/)) {
      const header = /^(\d+) xx/.exec(line);
      if (header) {
        satrec = satellites.get(Number(header[1]));
        continue;
      }
      const values = line.trim().split(/\s+/).map(Number);
      if (!satrec || values.length < 7) continue;
      const result = sgp4(satrec, values[0]);
      if (result === null) continue;
      const { x, y, z } = result.position;
      worst = Math.max(worst, Math.hypot(x - values[1], y - values[2], z - values[3]));
      compared++;
    }
    expect(compared).toBeGreaterThan(600);
    expect(worst).toBeLessThan(0.001);
  });
});

describe('Earth-fixed positions against Skyfield', () => {
  it.each(skyfield.positions)('satellite $id at $time', (reference) => {
    const time = Date.parse(reference.time);
    const state = stateAt(toSatrec(referenceRow(reference.id)), time);
    if (state === null) throw new Error('no position');
    const [x, y, z] = reference.ecefKm;
    const { position, velocity } = state;
    const distance = Math.hypot(x, y, z);
    const error = Math.hypot(position.x - x, position.y - y, position.z - z);
    // Skyfield also applies UT1-UTC, which moves a satellite by about 2 cm per km of radius.
    expect(error).toBeLessThan(0.05 + distance * 2e-5);

    const [vx, vy, vz] = reference.ecefVelocityKmS;
    expect(Math.hypot(velocity.x - vx, velocity.y - vy, velocity.z - vz)).toBeLessThan(0.001);

    const ground = toGeodetic(position);
    expect(ground.latitude).toBeCloseTo(reference.latitude, 2);
    expect(longitudeGap(ground.longitude, reference.longitude)).toBeLessThan(0.01);
    expect(ground.altitudeKm).toBeCloseTo(reference.altitudeKm, 1);
    expect(isSunlit(position, time)).toBe(reference.sunlit);
  });

  it.each(skyfield.sun)('sun elevation at $place, $time', (reference) => {
    const observer = createObserver(reference.latitude, reference.longitude);
    const elevation = sunElevation(observer, Date.parse(reference.time));
    expect(Math.abs(elevation - reference.altitude)).toBeLessThan(0.05);
  });
});
