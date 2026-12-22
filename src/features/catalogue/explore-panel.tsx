import { useMemo } from 'react';

import {
  GROUP_LABELS,
  GROUPS,
  matchesFilters,
  ORBIT_LABELS,
  ORBIT_TYPES,
  type Group,
  type OrbitType,
} from '@/core/classify';
import { formatCount } from '@/core/format';
import { ORBIT_COLORS } from '@/features/globe/palette';
import { NO_FILTERS, useStore } from '@/state/store';
import { useCatalogue } from './catalogue-provider';

export function ExplorePanel() {
  const catalogue = useCatalogue();
  const filters = useStore((state) => state.filters);
  const { toggleGroup, toggleOrbit, setFilters } = useStore.getState();

  const counts = useMemo(() => {
    const orbits: Record<OrbitType, number> = { LEO: 0, MEO: 0, GEO: 0, HEO: 0 };
    const groups = Object.fromEntries(GROUPS.map((group) => [group, 0])) as Record<Group, number>;
    for (const satellite of catalogue?.satellites ?? []) {
      orbits[satellite.orbit]++;
      for (const group of satellite.groups) groups[group]++;
    }
    return { orbits, groups };
  }, [catalogue]);
  const shown = useMemo(
    () => catalogue?.satellites.filter((satellite) => matchesFilters(satellite, filters)).length ?? 0,
    [catalogue, filters],
  );
  if (!catalogue) return null;
  const filtered = filters.groups.length + filters.orbits.length > 0;

  return (
    <div className="space-y-7">
      <fieldset>
        <legend className="mb-1 font-semibold">Orbit</legend>
        {ORBIT_TYPES.map((orbit) => (
          <label key={orbit} className="filter-row" title={ORBIT_LABELS[orbit].hint}>
            <input
              type="checkbox"
              checked={filters.orbits.includes(orbit)}
              onChange={() => toggleOrbit(orbit)}
            />
            <span className="size-2.5 rounded-full" style={{ background: ORBIT_COLORS[orbit] }} />
            <span className="flex-1">{ORBIT_LABELS[orbit].name}</span>
            <span className="text-dim">{formatCount(counts.orbits[orbit])}</span>
          </label>
        ))}
        <p className="mt-2 text-sm text-dim">Dimmed dots are in the Earth&rsquo;s shadow.</p>
      </fieldset>
      <fieldset>
        <legend className="mb-1 font-semibold">Group</legend>
        {GROUPS.map((group) => (
          <label key={group} className="filter-row">
            <input
              type="checkbox"
              checked={filters.groups.includes(group)}
              onChange={() => toggleGroup(group)}
            />
            <span className="flex-1">{GROUP_LABELS[group]}</span>
            <span className="text-dim">{formatCount(counts.groups[group])}</span>
          </label>
        ))}
      </fieldset>
      <p role="status" className="text-sm text-dim">
        {filtered
          ? shown === 0
            ? 'No satellite is in both the chosen groups and orbits. '
            : `Showing ${formatCount(shown)} of ${formatCount(catalogue.satellites.length)}. `
          : 'Choose any to show only those. '}
        {filtered && (
          <button type="button" className="text-link" onClick={() => setFilters(NO_FILTERS)}>
            Show all
          </button>
        )}
      </p>
    </div>
  );
}
