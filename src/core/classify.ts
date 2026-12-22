import type { CuratedGroup, ElementRow, ElementsPayload } from './elements';

export const ORBIT_TYPES = ['LEO', 'MEO', 'GEO', 'HEO'] as const;
export type OrbitType = (typeof ORBIT_TYPES)[number];

export const ORBIT_LABELS: Readonly<Record<OrbitType, { name: string; hint: string }>> = {
  LEO: { name: 'Low', hint: 'Up to about 2,000 km, circling in roughly 90 to 128 minutes' },
  MEO: { name: 'Medium', hint: 'Between low and geosynchronous, home of GPS and Galileo' },
  GEO: { name: 'Geosynchronous', hint: 'One orbit a day at about 35,800 km' },
  HEO: { name: 'High or elongated', hint: 'Stretched ellipses and orbits beyond geosynchronous' },
};

/**
 * Limits follow Space-Track's definitions: low Earth orbit is more than 11.25 orbits a
 * day, and an eccentricity of 0.25 or more counts as elongated whatever the period.
 */
export function orbitType(meanMotion: number, eccentricity: number): OrbitType {
  if (eccentricity >= 0.25) return 'HEO';
  if (meanMotion > 11.25) return 'LEO';
  if (meanMotion > 1.05) return 'MEO';
  if (meanMotion >= 0.95) return 'GEO';
  return 'HEO';
}

const EARTH_MU = 398_600.4418;
const MEAN_RADIUS_KM = 6378.137;

export interface OrbitShape {
  readonly periodMinutes: number;
  readonly perigeeKm: number;
  readonly apogeeKm: number;
}

export function orbitShape(meanMotion: number, eccentricity: number): OrbitShape {
  const radiansPerSecond = (meanMotion * 2 * Math.PI) / 86_400;
  const semiMajorAxis = Math.cbrt(EARTH_MU / radiansPerSecond ** 2);
  return {
    periodMinutes: 1440 / meanMotion,
    perigeeKm: semiMajorAxis * (1 - eccentricity) - MEAN_RADIUS_KM,
    apogeeKm: semiMajorAxis * (1 + eccentricity) - MEAN_RADIUS_KM,
  };
}

export const GROUPS = [
  'stations',
  'bright',
  'starlink',
  'oneweb',
  'kuiper',
  'navigation',
  'weather',
  'earth',
  'science',
] as const;
export type Group = (typeof GROUPS)[number];

export const GROUP_LABELS: Readonly<Record<Group, string>> = {
  stations: 'Space stations',
  bright: 'Brightest',
  starlink: 'Starlink',
  oneweb: 'OneWeb',
  kuiper: 'Amazon Leo (Kuiper)',
  navigation: 'Navigation',
  weather: 'Weather',
  earth: 'Earth observation',
  science: 'Science',
};

/** Constellations whose names identify every member, so no extra download is needed. */
const NAME_PREFIX = { starlink: 'STARLINK', oneweb: 'ONEWEB', kuiper: 'KUIPER' } as const;

export interface Satellite {
  readonly id: number;
  readonly name: string;
  readonly designator: string;
  readonly orbit: OrbitType;
  readonly groups: ReadonlySet<Group>;
  readonly row: ElementRow;
}

export function buildSatellites(payload: ElementsPayload): Satellite[] {
  const curated: [Group, ReadonlySet<number>][] = [['bright', new Set(payload.bright)]];
  const names: CuratedGroup[] = ['stations', 'navigation', 'weather', 'earth', 'science'];
  for (const name of names) curated.push([name, new Set(payload.groups[name])]);
  const prefixes = Object.entries(NAME_PREFIX) as [keyof typeof NAME_PREFIX, string][];

  return payload.satellites.map((row) => {
    const [id, name, designator, , meanMotion, eccentricity] = row;
    const groups = new Set<Group>();
    for (const [group, members] of curated) if (members.has(id)) groups.add(group);
    for (const [group, prefix] of prefixes) if (name.startsWith(prefix)) groups.add(group);
    return { id, name, designator, orbit: orbitType(meanMotion, eccentricity), groups, row };
  });
}

export interface Filters {
  /** Empty means every group. */
  readonly groups: readonly Group[];
  /** Empty means every orbit type. */
  readonly orbits: readonly OrbitType[];
}

export function matchesFilters(satellite: Satellite, filters: Filters): boolean {
  if (filters.orbits.length > 0 && !filters.orbits.includes(satellite.orbit)) return false;
  return filters.groups.length === 0 || filters.groups.some((g) => satellite.groups.has(g));
}
