import { create } from 'zustand';

import type { Filters, Group, OrbitType } from '@/core/classify';
import * as clocks from '@/core/clock';

export interface Place {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly zone: string;
}

export type Panel = 'overhead' | 'explore';
export type Sheet = 'closed' | 'panel' | 'details';

/**
 * UI state only. The catalogue is server state and lives in its own provider; positions
 * change every frame and never enter React at all.
 */
interface AppState {
  readonly clock: clocks.Clock;
  readonly selected: number | null;
  readonly hovered: number | null;
  readonly filters: Filters;
  /** Never leaves the browser: not in the URL, not in any request. */
  readonly place: Place | null;
  readonly panel: Panel;
  /** Phones only: what covers the lower half of the globe. */
  readonly sheet: Sheet;

  setClock(change: (clock: clocks.Clock, wall: number) => clocks.Clock): void;
  select(id: number | null): void;
  hover(id: number | null): void;
  toggleGroup(group: Group): void;
  toggleOrbit(orbit: OrbitType): void;
  setFilters(filters: Filters): void;
  setPlace(place: Place | null): void;
  openPanel(panel: Panel): void;
  setSheet(sheet: Sheet): void;
}

const toggle = <T>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

export const NO_FILTERS: Filters = { groups: [], orbits: [] };

export const useStore = create<AppState>()((set) => ({
  clock: clocks.LIVE,
  selected: null,
  hovered: null,
  filters: NO_FILTERS,
  place: null,
  panel: 'overhead',
  sheet: 'closed',

  setClock: (change) => set((state) => ({ clock: change(state.clock, Date.now()) })),
  // Choosing from an open sheet shows the choice in it; otherwise the globe stays in view.
  select: (selected) =>
    set(({ sheet }) => ({ selected, sheet: selected === null || sheet === 'closed' ? 'closed' : 'details' })),
  hover: (hovered) => set((state) => (state.hovered === hovered ? state : { hovered })),
  toggleGroup: (group) =>
    set(({ filters }) => ({ filters: { ...filters, groups: toggle(filters.groups, group) } })),
  toggleOrbit: (orbit) =>
    set(({ filters }) => ({ filters: { ...filters, orbits: toggle(filters.orbits, orbit) } })),
  setFilters: (filters) => set({ filters }),
  setPlace: (place) => set({ place }),
  openPanel: (panel) => set({ panel, sheet: 'panel' }),
  setSheet: (sheet) => set({ sheet }),
}));

/** The current simulated time, for code outside React's render. */
export const simTime = (): number => clocks.timeOf(useStore.getState().clock, Date.now());
