'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { buildSatellites, type Satellite } from '@/core/classify';
import { epochMs, isElementsPayload, type ElementsPayload, type SourceStatus } from '@/core/elements';
import { medianEpoch } from '@/core/reliability';
import { isRocketBody } from '@/core/search';

export interface Catalogue {
  readonly status: SourceStatus;
  readonly retrievedAt: number;
  /** Everything drawn, including bright rocket stages. */
  readonly satellites: readonly Satellite[];
  /** The same without the rocket stages. */
  readonly satelliteCount: number;
  /** Position of each satellite in `satellites`, which is also its index on the GPU. */
  readonly indexOf: ReadonlyMap<number, number>;
  readonly medianEpoch: number;
}

export type CatalogueState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'failed'; readonly retry: () => void }
  | { readonly phase: 'ready'; readonly catalogue: Catalogue };

const Context = createContext<CatalogueState>({ phase: 'loading' });

export const useCatalogueState = (): CatalogueState => useContext(Context);

export function useCatalogue(): Catalogue | null {
  const state = useContext(Context);
  return state.phase === 'ready' ? state.catalogue : null;
}

export function useSatellite(id: number | null): Satellite | null {
  const catalogue = useCatalogue();
  if (!catalogue || id === null) return null;
  const index = catalogue.indexOf.get(id);
  return index === undefined ? null : catalogue.satellites[index];
}

function toCatalogue(payload: ElementsPayload): Catalogue {
  const satellites = buildSatellites(payload);
  return {
    status: payload.status,
    retrievedAt: Date.parse(payload.retrievedAt),
    satellites,
    satelliteCount: satellites.filter((satellite) => !isRocketBody(satellite.name)).length,
    indexOf: new Map(satellites.map((satellite, index) => [satellite.id, index])),
    medianEpoch: medianEpoch(payload.satellites.map(epochMs)),
  };
}

export function CatalogueProvider({ children }: { readonly children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Catalogue | 'failed' | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const response = await fetch('/api/elements', { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload: unknown = await response.json();
        if (!isElementsPayload(payload)) throw new Error('Unexpected response');
        setResult(toCatalogue(payload));
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Could not load orbital elements', error);
        setResult('failed');
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setResult(null);
    setAttempt((n) => n + 1);
  }, []);

  const state = useMemo<CatalogueState>(() => {
    if (result === null) return { phase: 'loading' };
    return result === 'failed' ? { phase: 'failed', retry } : { phase: 'ready', catalogue: result };
  }, [result, retry]);

  return <Context value={state}>{children}</Context>;
}
