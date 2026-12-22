import { readFileSync } from 'node:fs';

import type { ElementRow } from '@/core/elements';

interface Point {
  time: string;
  azimuth: number;
  elevation: number;
}

interface Skyfield {
  start: string;
  elements: Record<string, Record<string, string>>;
  positions: {
    id: number;
    time: string;
    ecefKm: [number, number, number];
    ecefVelocityKmS: [number, number, number];
    latitude: number;
    longitude: number;
    altitudeKm: number;
    sunlit: boolean;
  }[];
  sun: { place: string; latitude: number; longitude: number; time: string; altitude: number }[];
  passes: {
    place: string;
    latitude: number;
    longitude: number;
    heightM: number;
    id: number;
    rise: Point;
    peak: Point;
    set: Point;
    sunlitAtPeak: boolean;
    sunAltitudeAtPeak: number;
  }[];
}

const file = (name: string): string =>
  readFileSync(new URL(`../reference/${name}`, import.meta.url), 'utf8');

/** Values calculated by Skyfield; see scripts/generate-reference.py. */
export const skyfield = JSON.parse(file('skyfield.json')) as Skyfield;

export function referenceRow(id: number): ElementRow {
  const e = skyfield.elements[String(id)];
  return [
    id,
    e.OBJECT_NAME,
    e.OBJECT_ID,
    e.EPOCH,
    Number(e.MEAN_MOTION),
    Number(e.ECCENTRICITY),
    Number(e.INCLINATION),
    Number(e.RA_OF_ASC_NODE),
    Number(e.ARG_OF_PERICENTER),
    Number(e.MEAN_ANOMALY),
    Number(e.BSTAR),
    Number(e.MEAN_MOTION_DOT),
    Number(e.MEAN_MOTION_DDOT),
  ];
}

export const verificationTles = (): string => file('SGP4-VER.TLE');
export const verificationOutput = (): string => file('tcppver.out');
