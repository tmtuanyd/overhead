import type { Satellite } from './classify';

/** What people call it, for satellites whose catalogue name is not the familiar one. */
const FAMILIAR_NAMES: Readonly<Record<number, string>> = {
  20580: 'Hubble Space Telescope',
  25544: 'International Space Station',
  48274: 'Tiangong space station',
};

export const familiarName = (id: number): string | undefined => FAMILIAR_NAMES[id];

/** Upper stages left in orbit. Many are among the brightest things in the night sky. */
export const isRocketBody = (name: string): boolean => /\bR\/B\b/.test(name);

const fold = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Lower is better; null is no match. */
function score(satellite: Satellite, query: string, digits: string | null): number | null {
  if (digits !== null) {
    const id = String(satellite.id);
    if (id === digits) return 0;
    if (id.startsWith(digits)) return 2;
  }
  const familiar = FAMILIAR_NAMES[satellite.id];
  if (familiar && fold(familiar).includes(query)) return 1;
  const name = fold(satellite.name);
  if (name === query) return 0;
  if (name.startsWith(query)) return 2;
  if (` ${name}`.includes(` ${query}`)) return 3;
  return name.includes(query) ? 4 : null;
}

export function searchSatellites(
  satellites: readonly Satellite[],
  text: string,
  limit: number,
): Satellite[] {
  const query = fold(text);
  if (query === '') return [];
  const digits = /^\d+$/.test(query) ? query : null;
  const hits: { satellite: Satellite; rank: number }[] = [];
  for (const satellite of satellites) {
    const rank = score(satellite, query, digits);
    if (rank !== null) hits.push({ satellite, rank });
  }
  hits.sort(
    (a, b) => a.rank - b.rank || a.satellite.name.length - b.satellite.name.length || a.satellite.id - b.satellite.id,
  );
  return hits.slice(0, limit).map((hit) => hit.satellite);
}
