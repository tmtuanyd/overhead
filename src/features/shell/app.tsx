'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { matchesFilters } from '@/core/classify';
import { formatCount } from '@/core/format';
import {
  CatalogueProvider,
  useCatalogueState,
  useSatellite,
} from '@/features/catalogue/catalogue-provider';
import { DataStatus } from '@/features/catalogue/data-status';
import { ExplorePanel } from '@/features/catalogue/explore-panel';
import { SatelliteSearch } from '@/features/catalogue/satellite-search';
import type { Insets } from '@/features/globe/camera-rig';
import { OverheadPanel } from '@/features/overhead/overhead-panel';
import { readPlace, writePlace } from '@/features/overhead/place-storage';
import { TonightProvider } from '@/features/overhead/tonight';
import { SatelliteCard, SatellitePanel } from '@/features/satellite/satellite-panel';
import { TimeBar } from '@/features/time/time-bar';
import { useStore, type Panel } from '@/state/store';
import { IconButton, PrimaryButton } from '@/ui/button';
import { GlobeArea } from './globe-area';
import { ShareButton } from './share-button';
import { applyUrl, useUrlState } from './use-url-state';

/** Must match the panel sizes in the classes below. */
const RAIL_WIDTH = 384;
const DETAIL_WIDTH = 328;
const WIDE = '(min-width: 1024px)';

function useWide(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener('change', notify);
      return () => query.removeEventListener('change', notify);
    },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

const PANELS: readonly { readonly id: Panel; readonly name: string }[] = [
  { id: 'overhead', name: 'Over you' },
  { id: 'explore', name: 'Explore' },
];

function PanelSwitch({ showCurrent }: { readonly showCurrent: boolean }) {
  const panel = useStore((state) => state.panel);
  const openPanel = useStore((state) => state.openPanel);
  return (
    <div className="flex gap-1 rounded-field bg-field p-1" role="group" aria-label="Panel">
      {PANELS.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={showCurrent && panel === id}
          onClick={() => openPanel(id)}
          className="min-h-10 flex-1 rounded-md px-3 font-medium text-dim transition-colors hover:text-ink aria-pressed:bg-press aria-pressed:text-ink"
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function Headline() {
  const state = useCatalogueState();
  const live = useStore((store) => store.clock.mode === 'live');
  const filters = useStore((store) => store.filters);
  if (state.phase === 'failed') {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-warn">
          The orbital data could not be loaded, so there is nothing to draw yet. Check your connection.
        </p>
        <PrimaryButton onClick={state.retry}>Try again</PrimaryButton>
      </div>
    );
  }
  if (state.phase === 'loading') {
    return (
      <p className="text-dim" role="status">
        Loading every active satellite.
      </p>
    );
  }
  const { satellites, satelliteCount } = state.catalogue;
  const filtered = filters.groups.length + filters.orbits.length > 0;
  return (
    <p className="text-dim">
      {filtered
        ? `${formatCount(satellites.filter((s) => matchesFilters(s, filters)).length)} chosen of ${formatCount(satellites.length)}.`
        : `${formatCount(satelliteCount)} satellites, ${live ? 'where they are right now' : 'at the time you chose'}.`}
    </p>
  );
}

function RailContent() {
  const panel = useStore((state) => state.panel);
  return panel === 'overhead' ? <OverheadPanel /> : <ExplorePanel />;
}

function Layout() {
  useUrlState();
  const wide = useWide();
  const { phase } = useCatalogueState();
  const selectedId = useStore((state) => state.selected);
  const satellite = useSatellite(selectedId);
  const sheet = useStore((state) => state.sheet);
  const setSheet = useStore((state) => state.setSheet);
  const sheetOpen = sheet !== 'closed';
  const unknown = phase === 'ready' && selectedId !== null && satellite === null;

  const insets = useMemo<Insets>(
    () =>
      wide
        ? { left: RAIL_WIDTH, right: satellite ? DETAIL_WIDTH : 0, top: 0, bottom: 116 }
        : { left: 0, right: 0, top: 56, bottom: sheetOpen ? window.innerHeight * 0.52 : satellite ? 300 : 250 },
    [wide, satellite, sheetOpen],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      const { selected, select } = useStore.getState();
      if (selected !== null) select(null);
      else setSheet('closed');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSheet]);

  const notice = unknown && (
    <div role="alert" className="flex items-start gap-2 rounded-field bg-field p-3 text-sm">
      <p className="flex-1">
        Satellite {selectedId} is not in the current list. It may have come down or stopped working since the
        link was made.
      </p>
      <button type="button" className="text-link" onClick={() => useStore.getState().select(null)}>
        Dismiss
      </button>
    </div>
  );

  if (wide) {
    return (
      <>
        <GlobeArea insets={insets} />
        <div className="scrim-bottom" />
        <div className="scrim-left" />
        {satellite && <div className="scrim-right" />}
        <aside aria-label="Find satellites and passes" className="fixed inset-y-0 left-0 z-10 flex w-96 flex-col gap-5 px-7 pt-7">
          <header>
            <h1 className="text-3xl font-bold tracking-tight">Overhead</h1>
            <Headline />
          </header>
          {phase === 'ready' && (
            <>
              <SatelliteSearch />
              {notice}
              <PanelSwitch showCurrent />
              <div className="scroll-area -mx-4 min-h-0 flex-1 px-4 pb-6">
                <RailContent />
              </div>
              <footer className="border-t border-line pt-3 pb-4">
                <DataStatus />
                <ShareButton />
              </footer>
            </>
          )}
        </aside>
        {satellite && (
          <aside aria-label="Chosen satellite" className="scroll-area fixed top-0 right-0 bottom-0 z-10 w-82 px-6 py-7">
            <SatellitePanel key={satellite.id} satellite={satellite} />
          </aside>
        )}
        {phase === 'ready' && (
          <div className="fixed bottom-5 z-10 px-7" style={{ left: RAIL_WIDTH, right: satellite ? DETAIL_WIDTH : 0 }}>
            <div className="mx-auto max-w-3xl">
              <TimeBar />
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <GlobeArea insets={insets} />
      <header className="pointer-events-none fixed inset-x-0 top-0 z-10 px-4 pt-3">
        <h1 className="text-2xl font-bold tracking-tight">Overhead</h1>
        {!sheetOpen && (
          <div className="pointer-events-auto w-fit text-sm">
            <Headline />
          </div>
        )}
      </header>
      {phase === 'ready' && (
        <div className="fixed inset-x-0 bottom-0 z-10 flex max-h-dvh flex-col bg-linear-to-t from-black from-85% to-transparent px-4 pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {sheetOpen ? (
            <div className="sheet scroll-area -mx-4 h-[52dvh] px-4 pt-4 pb-6">
              {satellite && sheet === 'details' ? (
                <SatellitePanel key={satellite.id} satellite={satellite} />
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <PanelSwitch showCurrent />
                    </div>
                    <IconButton icon="close" label="Close panel" onClick={() => setSheet('closed')} />
                  </div>
                  <SatelliteSearch />
                  <RailContent />
                  <footer className="border-t border-line pt-3">
                    <DataStatus />
                    <ShareButton />
                  </footer>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {notice}
              {satellite && <SatelliteCard satellite={satellite} />}
              <TimeBar />
              <PanelSwitch showCurrent={false} />
              <DataStatus />
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default function App() {
  const [ready] = useState(() => {
    applyUrl();
    const place = readPlace();
    if (place) useStore.setState({ place });
    return true;
  });
  useEffect(
    () =>
      useStore.subscribe((state, previous) => {
        if (state.place !== previous.place) writePlace(state.place);
      }),
    [],
  );
  return (
    ready && (
      <CatalogueProvider>
        <TonightProvider>
          <Layout />
        </TonightProvider>
      </CatalogueProvider>
    )
  );
}
