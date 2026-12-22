import { useEffect } from 'react';

import { jumpTo, LIVE, timeOf, type Clock } from '@/core/clock';
import { parseUrlState, toSearch } from '@/core/url-state';
import { useCatalogue } from '@/features/catalogue/catalogue-provider';
import { showSatellite } from '@/features/globe/view';
import { useStore } from '@/state/store';

const sharedTime = (clock: Clock): number | null => (clock.mode === 'live' ? null : timeOf(clock, Date.now()));

/** A link to exactly what is on screen, except the visitor's location. */
export function shareUrl(): string {
  const { selected, clock, filters } = useStore.getState();
  const search = toSearch({ satellite: selected, time: sharedTime(clock), filters });
  return `${location.origin}${location.pathname}${search}`;
}

/** Called once, before the first render, so that a shared link never flashes the default view. */
export function applyUrl(): void {
  const { satellite, time, filters } = parseUrlState(location.search);
  useStore.setState({
    selected: satellite,
    filters,
    clock: time === null ? LIVE : jumpTo(LIVE, time, Date.now()),
  });
}

/**
 * Keeps the address bar in step with the store. The time is written when the visitor changes
 * it, not as it runs: a URL that changed every second would be useless to copy.
 */
export function useUrlState(): void {
  const catalogue = useCatalogue();
  useEffect(
    () =>
      useStore.subscribe((state, previous) => {
        const same =
          state.selected === previous.selected &&
          state.clock === previous.clock &&
          state.filters === previous.filters;
        // Dragging the slider would exceed the browser's limit on history calls.
        if (!same) scheduleWrite();
      }),
    [],
  );
  useEffect(() => {
    const { selected } = useStore.getState();
    const index = selected === null ? undefined : catalogue?.indexOf.get(selected);
    if (catalogue && index !== undefined) showSatellite(catalogue.satellites[index]);
  }, [catalogue]);
}

let timer: ReturnType<typeof setTimeout> | undefined;
function scheduleWrite(): void {
  clearTimeout(timer);
  timer = setTimeout(() => history.replaceState(null, '', shareUrl()), 250);
}
