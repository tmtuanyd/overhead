import { GROUPS, ORBIT_TYPES, type Filters } from './classify';

export interface UrlState {
  readonly satellite: number | null;
  /** Null means live. */
  readonly time: number | null;
  readonly filters: Filters;
}

const EARLIEST = Date.UTC(1957, 9, 4);
const LATEST = Date.UTC(2057, 0, 1);

function parseList<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  const wanted = new Set((value ?? '').split(','));
  return allowed.filter((item) => wanted.has(item));
}

/** Reads a query string. Anything malformed is ignored rather than trusted. */
export function parseUrlState(search: string): UrlState {
  const params = new URLSearchParams(search);
  const id = params.get('sat') ?? '';
  const time = Date.parse(params.get('t') ?? '');
  return {
    satellite: /^\d{1,9}$/.test(id) ? Number(id) : null,
    time: time >= EARLIEST && time <= LATEST ? time : null,
    filters: {
      groups: parseList(params.get('groups'), GROUPS),
      orbits: parseList(params.get('orbits'), ORBIT_TYPES),
    },
  };
}

/** The observer's location is deliberately not part of this. */
export function toSearch(state: UrlState): string {
  const parts: string[] = [];
  if (state.satellite !== null) parts.push(`sat=${state.satellite}`);
  if (state.time !== null) {
    parts.push(`t=${new Date(state.time).toISOString().replace(/\.\d{3}Z$/, 'Z')}`);
  }
  if (state.filters.groups.length > 0) parts.push(`groups=${state.filters.groups.join(',')}`);
  if (state.filters.orbits.length > 0) parts.push(`orbits=${state.filters.orbits.join(',')}`);
  return parts.length === 0 ? '' : `?${parts.join('&')}`;
}
