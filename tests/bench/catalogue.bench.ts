import { expect, it } from 'vitest';

import { buildSatellites } from '@/core/classify';
import { toSatrec } from '@/core/elements';
import { createObserver, EARTH_RADIUS_KM, stateAt } from '@/core/frames';
import { FLOATS_PER_SATELLITE, type Keyframe } from '@/core/keyframes';
import { findPasses } from '@/core/passes';
import { pickNearest } from '@/core/picking';
import { loadSnapshot } from '@/server/snapshot';

const { catalogue, groups, retrievedAt } = await loadSnapshot();
const satellites = buildSatellites({ version: 1, status: 'snapshot', retrievedAt, groups, ...catalogue });
const satrecs = satellites.map((satellite) => toSatrec(satellite.row));
const start = Date.parse(retrievedAt);

function keyframe(time: number): Keyframe {
  const data = new Float32Array(satrecs.length * FLOATS_PER_SATELLITE);
  satrecs.forEach((satrec, i) => {
    const state = stateAt(satrec, time);
    if (!state) return;
    const { position: p, velocity: v } = state;
    data.set([p.x, p.y, p.z, v.x, v.y, v.z].map((n) => n / EARTH_RADIUS_KM), i * FLOATS_PER_SATELLITE);
  });
  return { time, data };
}

const WARM_UP = 10;
const RUNS = 60;

/** Median and 95th percentile after a warm-up, in milliseconds. */
function measure(work: (run: number) => void): { median: number; p95: number } {
  for (let run = 0; run < WARM_UP; run++) work(run);
  const times = Array.from({ length: RUNS }, (_, run) => {
    const began = performance.now();
    work(WARM_UP + run);
    return performance.now() - began;
  }).sort((x, y) => x - y);
  const at = (q: number): number => Number(times[Math.floor(RUNS * q)].toFixed(2));
  return { median: at(0.5), p95: at(0.95) };
}

it('measures the heavy work on the full catalogue', () => {
  const a = keyframe(start);
  const b = keyframe(start + 30_000);
  const shown = new Uint8Array(satellites.length).fill(1);
  const viewProjection = [0, 0, -1, -1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 4.9, 5];
  const view = { viewProjection, camera: { x: 5, y: 0, z: 0 }, width: 1440, height: 900 };
  const london = createObserver(51.507, -0.128);
  const bright = satellites.filter((s) => s.groups.has('bright')).map((s) => toSatrec(s.row));

  const results = {
    [`SGP4 and frame change, ${satellites.length} satellites`]: measure((run) => {
      for (const satrec of satrecs) stateAt(satrec, start + 30_000 * run);
    }),
    [`picking among ${satellites.length} satellites`]: measure((run) => {
      pickNearest(view, a, b, start + 12_000, shown, 600 + run, 430, 12);
    }),
    [`24 h of passes, ${bright.length} satellites`]: measure(() => {
      const search = { from: start, to: start + 86_400_000, minPeak: 10 };
      for (const satrec of bright) findPasses(satrec, london, search);
    }),
  };
  console.table(results);
  expect(Object.keys(results)).toHaveLength(3);
}, 120_000);
