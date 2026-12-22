import { describe, expect, it } from 'vitest';

import { buildSatellites, matchesFilters, orbitShape, orbitType } from '@/core/classify';
import { decodeCities, searchCities } from '@/core/cities';
import * as clock from '@/core/clock';
import { parseCoordinates } from '@/core/coordinates';
import type { ElementsPayload } from '@/core/elements';
import { toSatrec } from '@/core/elements';
import { EARTH_RADIUS_KM, stateAt } from '@/core/frames';
import { describeHeight, formatDuration } from '@/core/format';
import { keyframeStep, sampleKeyframes, type Keyframe } from '@/core/keyframes';
import { isBehindEarth, pickNearest } from '@/core/picking';
import { reliability } from '@/core/reliability';
import { searchSatellites } from '@/core/search';
import { parseUrlState, toSearch } from '@/core/url-state';
import { fromLocalInput, toLocalInput } from '@/core/zoned-time';
import { referenceRow } from './reference';

const DAY = 86_400_000;

describe('clock', () => {
  it('is live until something changes it', () => {
    expect(clock.timeOf(clock.LIVE, 5000)).toBe(5000);
    expect(clock.resume(clock.LIVE, 5000)).toBe(clock.LIVE);
  });

  it('runs faster without jumping', () => {
    const fast = clock.changeRate(clock.LIVE, 1, 1000);
    expect(clock.timeOf(fast, 1000)).toBe(1000);
    expect(clock.timeOf(fast, 2000)).toBe(1000 + 1000 * 10);
    const slow = clock.changeRate(fast, -1, 2000);
    expect(clock.timeOf(slow, 3000)).toBe(12_000);
  });

  it('holds still while paused and continues from there', () => {
    const paused = clock.pause(clock.LIVE, 1000);
    expect(clock.timeOf(paused, 99_000)).toBe(1000);
    const running = clock.resume(paused, 99_000);
    expect(clock.timeOf(running, 100_000)).toBe(2000);
  });

  it('keeps the rate across a jump and stops at the fastest rate', () => {
    let state: clock.Clock = clock.LIVE;
    for (let i = 0; i < 10; i++) state = clock.changeRate(state, 1, 0);
    expect(clock.speedOf(state)).toBe(900);
    expect(clock.speedOf(clock.jumpTo(state, 77, 0))).toBe(900);
  });
});

describe('keyframe interpolation', () => {
  const satrec = (id: number) => toSatrec(referenceRow(id));
  const start = Date.UTC(2026, 11, 22, 12);

  function keyframe(id: number, time: number): Keyframe {
    const state = stateAt(satrec(id), time);
    if (!state) throw new Error('no position');
    const { position: p, velocity: v } = state;
    return { time, data: Float32Array.from([p.x, p.y, p.z, v.x, v.y, v.z].map((n) => n / EARTH_RADIUS_KM)) };
  }

  it.each([
    [1, 0.01],
    [60, 0.05],
    [900, 0.5],
  ])('at %ix stays within %f km of SGP4, in both directions', (speed, limitKm) => {
    const step = keyframeStep(speed);
    for (const id of [25544, 20580, 40294, 41866]) {
      const a = keyframe(id, start);
      const b = keyframe(id, start + step);
      for (const s of [0.1, 0.35, 0.5, 0.8]) {
        const time = start + s * step;
        const exact = stateAt(satrec(id), time)?.position;
        for (const sample of [sampleKeyframes(a, b, time, 0), sampleKeyframes(b, a, time, 0)]) {
          if (!sample || !exact) throw new Error('no position');
          const error = Math.hypot(
            sample.x * EARTH_RADIUS_KM - exact.x,
            sample.y * EARTH_RADIUS_KM - exact.y,
            sample.z * EARTH_RADIUS_KM - exact.z,
          );
          expect(error).toBeLessThan(limitKm);
        }
      }
    }
  });
});

describe('picking', () => {
  // Camera at x = 5 looking at the origin, z up, 90 degree field of view, square view.
  const camera = { x: 5, y: 0, z: 0 };
  const viewProjection = [0, 0, -1, -1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 4.9, 5];
  const view = { viewProjection, camera, width: 200, height: 200 };
  const frame = (points: number[][]): Keyframe => ({
    time: 0,
    data: Float32Array.from(points.flatMap((p) => [...p, 0, 0, 0])),
  });
  const pick = (points: number[][], x: number, y: number, shown = points.map(() => 1)) =>
    pickNearest(view, frame(points), { ...frame(points), time: 1000 }, 500, Uint8Array.from(shown), x, y, 12);

  it('takes the satellite nearest the pointer', () => {
    const points = [
      [2, 0, 0],
      [2, 0.2, 0],
      [2, 0, 2],
    ];
    expect(pick(points, 100, 100)).toBe(0);
    expect(pick(points, 106, 100)).toBe(1);
    expect(pick(points, 100, 33)).toBe(2);
    expect(pick(points, 20, 20)).toBe(-1);
  });

  it('ignores hidden, missing and occluded satellites', () => {
    expect(pick([[2, 0, 0]], 100, 100, [0])).toBe(-1);
    expect(pick([[0, 0, 0]], 100, 100)).toBe(-1);
    expect(pick([[-2, 0, 0]], 100, 100)).toBe(-1);
    expect(isBehindEarth(camera, -2, 0, 0)).toBe(true);
    expect(isBehindEarth(camera, -2, 3, 0)).toBe(false);
  });
});

describe('orbit types', () => {
  it('follows Space-Track limits', () => {
    expect(orbitType(15.5, 0.001)).toBe('LEO');
    expect(orbitType(2.0056, 0.01)).toBe('MEO');
    expect(orbitType(1.0027, 0.0002)).toBe('GEO');
    expect(orbitType(2.006, 0.7)).toBe('HEO');
    expect(orbitType(0.5, 0.1)).toBe('HEO');
  });

  it('gives a geostationary orbit its known height', () => {
    expect(orbitShape(1.00273791, 0).perigeeKm).toBeCloseTo(35_786, -1);
  });
});

describe('catalogue', () => {
  const row = (id: number, name: string) =>
    [id, name, ...referenceRow(25544).slice(2)] as unknown as ElementsPayload['satellites'][number];
  const satellites = buildSatellites({
    version: 1,
    status: 'fresh',
    retrievedAt: '',
    bright: [25544],
    groups: { stations: [25544], navigation: [], weather: [], earth: [], science: [20580] },
    satellites: [row(25544, 'ISS (ZARYA)'), row(20580, 'HST'), row(44713, 'STARLINK-1007'), row(44714, 'STARLINK-1008')],
  });
  const ids = (query: string) => searchSatellites(satellites, query, 10).map((s) => s.id);

  it('finds by name, number and familiar name', () => {
    expect(ids('iss')).toEqual([25544]);
    expect(ids('starlink 1008')).toEqual([44714]);
    expect(ids('4471')).toEqual([44713, 44714]);
    expect(ids('hubble')).toEqual([20580]);
    expect(ids('  ')).toEqual([]);
  });

  it('filters by any chosen group and orbit', () => {
    const shown = (groups: ('stations' | 'starlink')[], orbits: ('LEO' | 'GEO')[] = []) =>
      satellites.filter((s) => matchesFilters(s, { groups, orbits })).length;
    expect(shown([])).toBe(4);
    expect(shown(['stations', 'starlink'])).toBe(3);
    expect(shown(['starlink'], ['GEO'])).toBe(0);
  });
});

describe('shareable URL', () => {
  it('survives a round trip', () => {
    const state = {
      satellite: 25544,
      time: Date.UTC(2026, 11, 24, 18, 30),
      filters: { groups: ['stations' as const], orbits: ['LEO' as const, 'GEO' as const] },
    };
    expect(toSearch(state)).toBe('?sat=25544&t=2026-12-24T18:30:00Z&groups=stations&orbits=LEO,GEO');
    expect(parseUrlState(toSearch(state))).toEqual(state);
  });

  it('ignores nonsense', () => {
    expect(parseUrlState('?sat=<script>&t=never&groups=x,stations')).toEqual({
      satellite: null,
      time: null,
      filters: { groups: ['stations'], orbits: [] },
    });
    expect(parseUrlState('?t=1066-10-14T00:00:00Z').time).toBeNull();
  });
});

describe('time zones', () => {
  it('converts to and from the clock on the wall', () => {
    const time = Date.UTC(2026, 11, 22, 15, 30);
    expect(toLocalInput(time, 'Asia/Ho_Chi_Minh')).toBe('2026-12-22T22:30');
    expect(fromLocalInput('2026-12-22T22:30', 'Asia/Ho_Chi_Minh')).toBe(time);
    expect(fromLocalInput('2026-07-01T12:00', 'America/New_York')).toBe(Date.UTC(2026, 6, 1, 16));
    expect(fromLocalInput('', 'UTC')).toBeNull();
  });

  it('is right on both sides of a daylight saving change', () => {
    expect(fromLocalInput('2026-03-29T00:30', 'Europe/London')).toBe(Date.UTC(2026, 2, 29, 0, 30));
    expect(fromLocalInput('2026-03-29T02:30', 'Europe/London')).toBe(Date.UTC(2026, 2, 29, 1, 30));
  });
});

describe('reliability', () => {
  it('worsens with distance from the epoch in either direction', () => {
    expect(reliability(DAY, 0)).toBe('good');
    expect(reliability(-5 * DAY, 0)).toBe('rough');
    expect(reliability(30 * DAY, 0)).toBe('poor');
  });
});

describe('places', () => {
  it('reads coordinates in the usual notations', () => {
    expect(parseCoordinates('21.03, 105.85')).toEqual({ latitude: 21.03, longitude: 105.85 });
    expect(parseCoordinates('33.9 S 151.2 E')).toEqual({ latitude: -33.9, longitude: 151.2 });
    expect(parseCoordinates('51.5N, 0.1W')).toEqual({ latitude: 51.5, longitude: -0.1 });
    for (const text of ['91, 0', '10, 181', 'Hanoi', '12']) expect(parseCoordinates(text)).toBeNull();
  });

  it('finds cities without their accents, largest first', () => {
    const cities = decodeCities([
      ['London', '', 'United Kingdom', 51.5, -0.1],
      ['São Paulo', 'Sao Paulo', 'Brazil', -23.6, -46.6],
      ['London', '', 'Canada', 43, -81.2],
    ]);
    expect(searchCities(cities, 'são p', 5)[0].country).toBe('Brazil');
    expect(searchCities(cities, 'sao', 5)).toHaveLength(1);
    expect(searchCities(cities, 'london', 5).map((c) => c.country)).toEqual(['United Kingdom', 'Canada']);
  });
});

describe('text', () => {
  it('describes directions and durations in words', () => {
    expect(describeHeight(86, 10)).toBe('Almost straight up');
    expect(describeHeight(30, 230)).toBe('Halfway up in the southwest');
    expect(describeHeight(12, 359)).toBe('Low in the north');
    expect(formatDuration(134 * 60_000)).toBe('2 h 14 min');
    expect(formatDuration(-3 * DAY)).toBe('3 days');
  });
});
