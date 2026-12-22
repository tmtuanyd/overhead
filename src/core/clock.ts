/**
 * Simulated time as a pure value. The clock never ticks: it stores an anchor, and the
 * time is computed from the wall clock when somebody asks. Nothing drifts, a sleeping tab
 * wakes up at the right time, and React does not re-render sixty times a second.
 */
export type Clock =
  | { readonly mode: 'live' }
  | {
      readonly mode: 'manual';
      readonly simAnchor: number;
      readonly wallAnchor: number;
      /** Simulated seconds per real second. */
      readonly rate: number;
      readonly paused: boolean;
    };

export const LIVE: Clock = { mode: 'live' };

export const RATES = [1, 10, 60, 300, 900] as const;
export type Rate = (typeof RATES)[number];

export function timeOf(clock: Clock, wall: number): number {
  if (clock.mode === 'live') return wall;
  if (clock.paused) return clock.simAnchor;
  return clock.simAnchor + (wall - clock.wallAnchor) * clock.rate;
}

/** Simulated milliseconds per real millisecond, zero when paused. */
export function speedOf(clock: Clock): number {
  if (clock.mode === 'live') return 1;
  return clock.paused ? 0 : clock.rate;
}

export const isPaused = (clock: Clock): boolean => clock.mode === 'manual' && clock.paused;

/** Rate the clock runs at, or will run at once resumed. */
export const rateOf = (clock: Clock): number => (clock.mode === 'live' ? 1 : clock.rate);

export function pause(clock: Clock, wall: number): Clock {
  return {
    mode: 'manual',
    simAnchor: timeOf(clock, wall),
    wallAnchor: wall,
    rate: rateOf(clock),
    paused: true,
  };
}

export function resume(clock: Clock, wall: number): Clock {
  if (clock.mode === 'live' || !clock.paused) return clock;
  return { ...clock, wallAnchor: wall, paused: false };
}

/** Move to the next faster (+1) or slower (-1) rate, keeping the current moment. */
export function changeRate(clock: Clock, direction: 1 | -1, wall: number): Clock {
  const current = rateOf(clock);
  const index = RATES.findIndex((rate) => rate >= current);
  const rate = RATES[Math.max(0, Math.min(RATES.length - 1, index + direction))];
  if (rate === current && !isPaused(clock)) return clock;
  return {
    mode: 'manual',
    simAnchor: timeOf(clock, wall),
    wallAnchor: wall,
    rate,
    paused: false,
  };
}

/** Jump to a moment, keeping the rate and whether the clock is paused. */
export function jumpTo(clock: Clock, time: number, wall: number): Clock {
  return {
    mode: 'manual',
    simAnchor: time,
    wallAnchor: wall,
    rate: rateOf(clock),
    paused: isPaused(clock),
  };
}
