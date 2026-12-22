'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { Pass } from '@/core/passes';
import { familiarName } from '@/core/search';
import { useCatalogue } from '@/features/catalogue/catalogue-provider';
import { useSimTime } from '@/features/time/use-sim-time';
import { useStore } from '@/state/store';
import { usePasses, type PassQuery } from './use-passes';

const HOUR = 3_600_000;

interface Tonight {
  /** Passes of the brightest satellites in the coming day that are not over yet. */
  readonly passes: readonly Pass[];
  /** The ones worth going outside for: visible, and high or famous. */
  readonly highlights: readonly Pass[];
  readonly searching: boolean;
}

const Context = createContext<Tonight>({ passes: [], highlights: [], searching: false });
export const useTonight = (): Tonight => useContext(Context);

const HIGHLIGHT_ELEVATION = 50;

export const isHighlight = ({ visibility, satelliteId }: Pass): boolean =>
  visibility.kind === 'visible' &&
  (visibility.best.elevation >= HIGHLIGHT_ELEVATION || familiarName(satelliteId) !== undefined);

/** A visible pass is over for the observer once the satellite fades, even if it sets later. */
const lastMoment = ({ visibility, set }: Pass): number =>
  visibility.kind === 'visible' ? visibility.to : (set?.time ?? Infinity);

/** One search shared by the list and the time strip. */
export function TonightProvider({ children }: { readonly children: ReactNode }) {
  const catalogue = useCatalogue();
  const place = useStore((state) => state.place);
  const time = useSimTime(5_000);
  // Searching again each simulated hour is often enough, and keeps fast playback cheap.
  const hour = Math.floor(time / HOUR) * HOUR;

  const rows = useMemo(
    () => catalogue?.satellites.filter((s) => s.groups.has('bright')).map((s) => s.row) ?? null,
    [catalogue],
  );
  const query = useMemo<PassQuery | null>(
    () => (rows && place ? { rows, place, from: hour, hours: 25 } : null),
    [rows, place, hour],
  );
  const { passes, searching } = usePasses(query);
  const value = useMemo(() => {
    const coming = passes.filter((pass) => lastMoment(pass) > time);
    return { passes: coming, highlights: coming.filter(isHighlight), searching };
  }, [passes, searching, time]);
  return <Context value={value}>{children}</Context>;
}
