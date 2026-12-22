import {
  checkForDecay,
  eciToEcf,
  eciToEcfVelocity,
  eciToGeodetic,
  geodeticToEcf,
  gstime,
  propagate,
  type SatRec,
} from 'satellite.js';

import { dot, length, scale, subtract, type Vec3 } from './vec3';

/**
 * Reference frames used in this app.
 *
 * SGP4 returns positions in TEME: an Earth-centred frame that does not turn with the
 * ground. Everything we draw or compare with a place on Earth is Earth-fixed (ECEF):
 * x through 0N 0E, z through the north pole. Turning TEME by Greenwich mean sidereal
 * time gives ECEF. Polar motion and UT1-UTC are left out; together they are worth tens
 * of metres, far below SGP4's own error of about a kilometre.
 *
 * The 3D scene uses ECEF directly, in units of EARTH_RADIUS_KM, with z up. There is no
 * other convention to convert to.
 */
export const EARTH_RADIUS_KM = 6378.137;
export const EARTH_FLATTENING = 1 / 298.257223563;

const DEG = Math.PI / 180;

export interface EcefState {
  readonly position: Vec3;
  readonly velocity: Vec3;
  /** Speed relative to the stars, the usual meaning of orbital speed. */
  readonly inertialSpeed: number;
}

export interface GeodeticPosition {
  readonly latitude: number;
  readonly longitude: number;
  readonly altitudeKm: number;
}

/** Position in km and velocity in km/s, or null when SGP4 has no valid answer. */
export function stateAt(satrec: SatRec, timeMs: number): EcefState | null {
  const date = new Date(timeMs);
  const teme = propagate(satrec, date);
  if (teme === null || checkForDecay(satrec)) return null;
  const gmst = gstime(date);
  const position = eciToEcf(teme.position, gmst);
  if (!Number.isFinite(position.x)) return null;
  return {
    position,
    velocity: eciToEcfVelocity(teme.position, teme.velocity, gmst),
    inertialSpeed: length(teme.velocity),
  };
}

export function toGeodetic(ecef: Vec3): GeodeticPosition {
  // At sidereal time zero the two frames coincide, so the ECI function applies unchanged.
  const { latitude, longitude, height } = eciToGeodetic(ecef, 0);
  return { latitude: latitude / DEG, longitude: longitude / DEG, altitudeKm: height };
}

export function fromGeodetic(latitude: number, longitude: number, altitudeKm = 0): Vec3 {
  return geodeticToEcf({
    latitude: latitude * DEG,
    longitude: longitude * DEG,
    height: altitudeKm,
  });
}

/** A place on the ground with its local axes, precomputed because passes reuse it often. */
export interface Observer {
  readonly latitude: number;
  readonly longitude: number;
  readonly position: Vec3;
  readonly up: Vec3;
  readonly north: Vec3;
  readonly east: Vec3;
}

export function createObserver(latitude: number, longitude: number, altitudeKm = 0): Observer {
  const sinLat = Math.sin(latitude * DEG);
  const cosLat = Math.cos(latitude * DEG);
  const sinLon = Math.sin(longitude * DEG);
  const cosLon = Math.cos(longitude * DEG);
  return {
    latitude,
    longitude,
    position: fromGeodetic(latitude, longitude, altitudeKm),
    up: { x: cosLat * cosLon, y: cosLat * sinLon, z: sinLat },
    north: { x: -sinLat * cosLon, y: -sinLat * sinLon, z: cosLat },
    east: { x: -sinLon, y: cosLon, z: 0 },
  };
}

export interface LookAngle {
  /** Degrees clockwise from true north. */
  readonly azimuth: number;
  /** Degrees above the horizon, ignoring refraction. */
  readonly elevation: number;
}

export function directionToLookAngle(observer: Observer, direction: Vec3): LookAngle {
  const azimuth = Math.atan2(dot(direction, observer.east), dot(direction, observer.north)) / DEG;
  const sine = dot(direction, observer.up) / length(direction);
  return {
    azimuth: (azimuth + 360) % 360,
    elevation: Math.asin(Math.max(-1, Math.min(1, sine))) / DEG,
  };
}

export function lookAngle(observer: Observer, target: Vec3): LookAngle {
  return directionToLookAngle(observer, subtract(target, observer.position));
}

/** Kilometres to scene units (Earth radii). */
export const toScene = (km: Vec3): Vec3 => scale(km, 1 / EARTH_RADIUS_KM);
