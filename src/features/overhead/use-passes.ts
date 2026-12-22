import { useEffect, useState } from 'react';

import type { ElementRow } from '@/core/elements';
import type { Pass } from '@/core/passes';
import type { PassReply, PassRequest } from '@/workers/protocol';
import type { Place } from '@/state/store';

export interface PassQuery {
  readonly rows: readonly ElementRow[];
  readonly place: Place;
  readonly from: number;
  readonly hours: number;
}

/** Passes that never climb above this are lost behind buildings. */
export const LOWEST_PEAK = 10;

/** One worker for all pass searches, separate from the one that keeps the globe moving. */
let worker: Worker | null = null;
let lastTicket = 0;
const waiting = new Map<number, (passes: readonly Pass[]) => void>();

function search({ rows, place, from, hours }: PassQuery, done: (passes: readonly Pass[]) => void) {
  if (!worker) {
    worker = new Worker(new URL('../../workers/passes.worker.ts', import.meta.url), {
      type: 'module',
      name: 'passes',
    });
    worker.onmessage = ({ data }: MessageEvent<PassReply>) => {
      performance.measure('sgp4: find passes', { start: performance.now() - data.ms, duration: data.ms });
      waiting.get(data.ticket)?.(data.passes);
      waiting.delete(data.ticket);
    };
  }
  const ticket = ++lastTicket;
  waiting.set(ticket, done);
  const request: PassRequest = {
    ticket,
    rows,
    latitude: place.latitude,
    longitude: place.longitude,
    from,
    to: from + hours * 3_600_000,
    minPeak: LOWEST_PEAK,
  };
  worker.postMessage(request);
  return () => void waiting.delete(ticket);
}

export interface PassResult {
  readonly passes: readonly Pass[];
  /** True while a newer search is running and these belong to an older question. */
  readonly searching: boolean;
}

/** Pass a memoised query, or null when there is nothing to search. Only the latest answer counts. */
export function usePasses(query: PassQuery | null): PassResult {
  const [answer, setAnswer] = useState<{ query: PassQuery; passes: readonly Pass[] } | null>(null);
  useEffect(() => {
    if (!query) return;
    return search(query, (passes) => setAnswer({ query, passes }));
  }, [query]);

  if (!query) return { passes: [], searching: false };
  // Yesterday's list is still useful while today's loads, but another city's is wrong.
  const usable = answer?.query.place === query.place && answer.query.rows === query.rows;
  return { passes: usable ? answer.passes : [], searching: answer?.query !== query };
}
