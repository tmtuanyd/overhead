import type { SatRec } from 'satellite.js';

import { lookAngle, stateAt, type LookAngle, type Observer } from './frames';
import { isSunlit, sunElevation } from './sun';
import { dot, length, subtract } from './vec3';

export interface PassPoint extends LookAngle {
  readonly time: number;
}

export type PassVisibility =
  /** The satellite is sunlit against a dark sky for part of the pass. */
  | {
      readonly kind: 'visible';
      readonly from: number;
      readonly to: number;
      /** The highest point while visible. The pass itself may peak later, in the dark. */
      readonly best: PassPoint;
    }
  /** The sky is too bright for the whole pass. */
  | { readonly kind: 'daylight' }
  /** The sky is dark, but the satellite is in the Earth's shadow. */
  | { readonly kind: 'shadow' };

export interface Pass {
  readonly satelliteId: number;
  /** Null when the satellite was already up further back than we search. */
  readonly rise: PassPoint | null;
  readonly peak: PassPoint;
  /** Null when it stays up beyond the search window. */
  readonly set: PassPoint | null;
  readonly visibility: PassVisibility;
  /** Points along the arc for drawing it on a sky chart. */
  readonly path: readonly PassPoint[];
}

export interface PassSearch {
  readonly from: number;
  readonly to: number;
  /** Passes that peak lower than this, in degrees, are hidden by buildings and haze. */
  readonly minPeak: number;
}

/** Below this, trees, buildings and haze usually win. */
export const USEFUL_ELEVATION = 10;
/** The sun must be this far down, in degrees, for a bright satellite to stand out. */
export const DARK_SKY_SUN_ELEVATION = -6;

const MINUTE = 60_000;
const VISIBILITY_STEP = 10_000;
const PATH_POINTS = 24;
const TIME_TOLERANCE = 50;

/** Elevation in degrees as a function of time; -90 where SGP4 has no answer. */
function elevationOf(satrec: SatRec, observer: Observer): (time: number) => number {
  return (time) => {
    const state = stateAt(satrec, time);
    if (state === null) return -90;
    const range = subtract(state.position, observer.position);
    return (Math.asin(dot(range, observer.up) / length(range)) * 180) / Math.PI;
  };
}

/** Golden-section search for the maximum of a function with one peak in [low, high]. */
function findPeak(f: (t: number) => number, low: number, high: number): number {
  const ratio = (Math.sqrt(5) - 1) / 2;
  let a = low;
  let b = high;
  let c = b - ratio * (b - a);
  let d = a + ratio * (b - a);
  let fc = f(c);
  let fd = f(d);
  while (b - a > TIME_TOLERANCE) {
    if (fc > fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - ratio * (b - a);
      fc = f(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + ratio * (b - a);
      fd = f(d);
    }
  }
  return (a + b) / 2;
}

/** Bisection for the moment the elevation crosses the horizon between two times. */
function findCrossing(f: (t: number) => number, below: number, above: number): number {
  let low = below;
  let high = above;
  while (Math.abs(high - low) > TIME_TOLERANCE) {
    const middle = (low + high) / 2;
    if (f(middle) > 0) high = middle;
    else low = middle;
  }
  return (low + high) / 2;
}

/** Walk away from the peak until the satellite is below the horizon, then refine. */
function findHorizon(
  f: (t: number) => number,
  peak: number,
  step: number,
  reach: number,
): number | null {
  const steps = Math.ceil(reach / Math.abs(step));
  for (let i = 1; i <= steps; i++) {
    const time = peak + i * step;
    if (f(time) <= 0) return findCrossing(f, time, time - step);
  }
  return null;
}

function judgeVisibility(
  satrec: SatRec,
  observer: Observer,
  from: number,
  to: number,
): PassVisibility {
  let start: number | null = null;
  let end = 0;
  let best: PassPoint = { time: from, azimuth: 0, elevation: -90 };
  let sawDarkSky = false;
  // A pass that lasts hours does not need ten-second precision.
  const step = Math.max(VISIBILITY_STEP, (to - from) / 400);
  for (let time = from; time <= to; time += step) {
    const state = stateAt(satrec, time);
    if (state === null) continue;
    const look = lookAngle(observer, state.position);
    if (look.elevation < USEFUL_ELEVATION) continue;
    const dark = sunElevation(observer, time) < DARK_SKY_SUN_ELEVATION;
    sawDarkSky ||= dark;
    if (dark && isSunlit(state.position, time)) {
      start ??= time;
      end = time;
      if (look.elevation > best.elevation) best = { time, ...look };
    } else if (start !== null) {
      break;
    }
  }
  if (start !== null) return { kind: 'visible', from: start, to: end, best };
  return { kind: sawDarkSky ? 'shadow' : 'daylight' };
}

/**
 * Every pass of one satellite over one place, in time order.
 *
 * The elevation is sampled coarsely, each local maximum is refined, and the horizon
 * crossings are then found on either side of it. The coarse step is a small fraction of
 * the orbit, so a pass cannot fall between two samples.
 */
export function findPasses(satrec: SatRec, observer: Observer, search: PassSearch): Pass[] {
  const elevation = elevationOf(satrec, observer);
  const periodMs = ((2 * Math.PI) / satrec.no) * MINUTE;
  const step = Math.min(10 * MINUTE, periodMs / 90);
  const pointAt = (time: number): PassPoint => {
    const state = stateAt(satrec, time);
    return state === null
      ? { time, azimuth: 0, elevation: -90 }
      : { time, ...lookAngle(observer, state.position) };
  };

  // A pass already under way is worth listing, so begin at its rise rather than half way.
  let start = search.from;
  while (elevation(start) > 0 && search.from - start < periodMs) start -= step;

  const passes: Pass[] = [];
  let before = elevation(start - step);
  let here = elevation(start);
  for (let time = start; time <= search.to; time += step) {
    const after = elevation(time + step);
    const isPeak = here >= before && here > after;
    if (isPeak && here > -30) {
      const peakTime = findPeak(elevation, time - step, time + step);
      const peak = pointAt(peakTime);
      const last = passes.at(-1);
      if (last && peakTime <= (last.set?.time ?? Infinity)) {
        // An elongated orbit can rise and dip twice in one pass. Keep the higher peak.
        if (peak.elevation > last.peak.elevation) passes[passes.length - 1] = { ...last, peak };
      } else if (peak.elevation >= search.minPeak) {
        const fine = Math.min(MINUTE, step);
        const rise = findHorizon(elevation, peakTime, -fine, periodMs);
        const set = findHorizon(elevation, peakTime, fine, periodMs);
        const from = rise ?? search.from;
        const to = set ?? search.to;
        passes.push({
          satelliteId: Number(satrec.satnum),
          rise: rise === null ? null : pointAt(rise),
          peak,
          set: set === null ? null : pointAt(set),
          visibility: judgeVisibility(satrec, observer, from, to),
          path: Array.from({ length: PATH_POINTS + 1 }, (_, i) =>
            pointAt(from + ((to - from) * i) / PATH_POINTS),
          ),
        });
      }
    }
    before = here;
    here = after;
  }
  return passes;
}
