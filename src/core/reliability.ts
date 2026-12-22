/**
 * How far SGP4 can be trusted from the epoch of its elements. Error starts at about 1 km
 * and grows by roughly 1 to 3 km a day in low orbit (Vallado et al., AIAA 2006-6753), faster
 * when the satellite manoeuvres or the atmosphere swells.
 */
export type Reliability = 'good' | 'rough' | 'poor';

export const GOOD_DAYS = 3;
export const ROUGH_DAYS = 14;
const DAY = 86_400_000;

export function reliability(time: number, epoch: number): Reliability {
  const days = Math.abs(time - epoch) / DAY;
  if (days <= GOOD_DAYS) return 'good';
  return days <= ROUGH_DAYS ? 'rough' : 'poor';
}

export function medianEpoch(epochs: readonly number[]): number {
  const sorted = [...epochs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
