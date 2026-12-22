import { eciToEcf, gstime, jday, shadowFraction, sunPos } from 'satellite.js';

import { directionToLookAngle, type Observer } from './frames';
import { normalize, type Vec3 } from './vec3';

const KM_PER_AU = 149_597_870.7;

/** The sun's position in the Earth-fixed frame, in astronomical units. */
export function sunPositionAu(timeMs: number): Vec3 {
  const date = new Date(timeMs);
  return eciToEcf(sunPos(jday(date)).rsun, gstime(date));
}

export const sunDirection = (timeMs: number): Vec3 => normalize(sunPositionAu(timeMs));

export function sunElevation(observer: Observer, timeMs: number): number {
  const sun = sunPositionAu(timeMs);
  const fromObserver = {
    x: sun.x - observer.position.x / KM_PER_AU,
    y: sun.y - observer.position.y / KM_PER_AU,
    z: sun.z - observer.position.z / KM_PER_AU,
  };
  return directionToLookAngle(observer, fromObserver).elevation;
}

/**
 * Whether sunlight reaches a satellite. The geometry only needs both vectors in the same
 * frame, so it works in ECEF as well as in TEME. Counts as lit until half the sun's disc
 * is hidden, since a satellite fades as it crosses the penumbra.
 */
export function isSunlit(satelliteEcefKm: Vec3, timeMs: number): boolean {
  return shadowFraction(sunPositionAu(timeMs), satelliteEcefKm) < 0.5;
}

export type SkyLight = 'day' | 'civil' | 'nautical' | 'astronomical' | 'night';

/** Standard twilight bands from the sun's elevation in degrees. */
export function skyLight(elevation: number): SkyLight {
  if (elevation > -0.833) return 'day';
  if (elevation > -6) return 'civil';
  if (elevation > -12) return 'nautical';
  if (elevation > -18) return 'astronomical';
  return 'night';
}
