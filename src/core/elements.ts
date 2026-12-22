import { json2satrec, type SatRec } from 'satellite.js';

/**
 * One satellite's orbital elements (CCSDS OMM mean elements), as sent to the browser.
 * A tuple rather than an object: 17,000 repeated sets of key names would triple the payload.
 */
export type ElementRow = readonly [
  id: number,
  name: string,
  designator: string,
  epoch: string,
  meanMotion: number,
  eccentricity: number,
  inclination: number,
  rightAscension: number,
  argumentOfPerigee: number,
  meanAnomaly: number,
  bstar: number,
  meanMotionDot: number,
  meanMotionDdot: number,
];

export type SourceStatus = 'fresh' | 'stale' | 'snapshot';

export type CuratedGroup = 'stations' | 'navigation' | 'weather' | 'earth' | 'science';

export interface ElementsPayload {
  readonly version: 1;
  readonly status: SourceStatus;
  /** When these elements were downloaded from CelesTrak. */
  readonly retrievedAt: string;
  /** Satellites CelesTrak lists among the brightest. */
  readonly bright: readonly number[];
  readonly groups: Readonly<Record<CuratedGroup, readonly number[]>>;
  readonly satellites: readonly ElementRow[];
}

/**
 * Browser-side check of our own API. The server has already validated every value with
 * the full schema, so this only guards against a truncated or mismatched response.
 */
export function isElementsPayload(value: unknown): value is ElementsPayload {
  if (typeof value !== 'object' || value === null) return false;
  const payload = value as Partial<Record<keyof ElementsPayload, unknown>>;
  if (payload.version !== 1 || typeof payload.retrievedAt !== 'string') return false;
  if (!Array.isArray(payload.satellites) || payload.satellites.length === 0) return false;
  if (!Array.isArray(payload.bright) || typeof payload.groups !== 'object') return false;
  const last: unknown = payload.satellites[payload.satellites.length - 1];
  return Array.isArray(last) && last.length === 13 && typeof last[0] === 'number';
}

export function toSatrec(row: ElementRow): SatRec {
  return json2satrec({
    OBJECT_NAME: row[1],
    OBJECT_ID: row[2],
    EPOCH: row[3],
    MEAN_MOTION: row[4],
    ECCENTRICITY: row[5],
    INCLINATION: row[6],
    RA_OF_ASC_NODE: row[7],
    ARG_OF_PERICENTER: row[8],
    MEAN_ANOMALY: row[9],
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: row[0],
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 0,
    BSTAR: row[10],
    MEAN_MOTION_DOT: row[11],
    MEAN_MOTION_DDOT: row[12],
  });
}

/** OMM epochs are UTC but carry no zone suffix, which `Date` would read as local time. */
export function epochMs(row: ElementRow): number {
  return Date.parse(row[3].endsWith('Z') ? row[3] : `${row[3]}Z`);
}
