import type { ElementsPayload } from '@/core/elements';
import type { Catalogue } from './celestrak';
import type { Logger } from './log';
import type { Snapshot } from './snapshot';

/**
 * Decides which orbital elements to serve and, above all, when CelesTrak may be asked.
 *
 * Time is divided into two-hour slots, CelesTrak's update interval. What happened in each
 * slot is remembered in a cache shared by every server instance: a catalogue, a failure, or
 * nothing. Two rules follow:
 *
 *   1. A slot is used at most once, and a failure counts. An error is never retried
 *      before the next chance, whatever the traffic.
 *   2. A slot is skipped if the one before it was used. Two requests are therefore always
 *      at least two hours apart, even across a slot boundary, and usually four.
 *
 * Old slots double as the store of last good data, so a failure falls back to the newest
 * catalogue of the past day before it falls back to the committed snapshot.
 */
export const SLOT_MS = 2 * 60 * 60 * 1000;
const LOOK_BACK_SLOTS = 12;
const FRESH_MS = 3 * SLOT_MS;

export type SlotRecord =
  | { readonly kind: 'catalogue'; readonly at: number; readonly catalogue: Catalogue }
  | { readonly kind: 'failure'; readonly at: number; readonly reason: string }
  | { readonly kind: 'unused' };

/**
 * Returns what is remembered about a slot. If nothing is, it runs `recordSlot` for that slot
 * and remembers the answer. The production version is Next.js's shared data cache.
 */
export type SlotMemory = (slot: number) => Promise<SlotRecord>;

export const slotOf = (time: number): number => Math.floor(time / SLOT_MS);

/** The body behind SlotMemory. Only the slot we are in can reach the network. */
export async function recordSlot(
  slot: number,
  now: () => number,
  download: () => Promise<Catalogue>,
  log: Logger,
): Promise<SlotRecord> {
  if (slot !== slotOf(now())) return { kind: 'unused' };
  const at = now();
  try {
    return { kind: 'catalogue', at, catalogue: await download() };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    // CelesTrak asks for failures to reach a person: alert on this event.
    log.error('upstream.failed', { reason, slot });
    return { kind: 'failure', at, reason };
  }
}

export interface ElementsServiceOptions {
  readonly memory: SlotMemory;
  readonly snapshot: () => Promise<Snapshot>;
  readonly now: () => number;
}

export interface ElementsService {
  current(): Promise<ElementsPayload>;
}

type Good = Extract<SlotRecord, { kind: 'catalogue' }>;

export function createElementsService(options: ElementsServiceOptions): ElementsService {
  let pending: Promise<ElementsPayload> | undefined;
  let held: { slot: number; payload: ElementsPayload } | undefined;

  async function newestCatalogue(slot: number): Promise<Good | null> {
    const previous = await options.memory(slot - 1);
    if (previous.kind === 'unused') {
      const current = await options.memory(slot);
      if (current.kind === 'catalogue') return current;
    }
    if (previous.kind === 'catalogue') return previous;
    for (let age = 2; age <= LOOK_BACK_SLOTS; age++) {
      const older = await options.memory(slot - age);
      if (older.kind === 'catalogue') return older;
    }
    return null;
  }

  async function build(slot: number): Promise<ElementsPayload> {
    const [snapshot, newest] = [await options.snapshot(), await newestCatalogue(slot)];
    const useSnapshot = newest === null || newest.at < Date.parse(snapshot.retrievedAt);
    const { catalogue, status, retrievedAt } = useSnapshot
      ? {
          catalogue: snapshot.catalogue,
          status: 'snapshot' as const,
          retrievedAt: snapshot.retrievedAt,
        }
      : {
          catalogue: newest.catalogue,
          status: options.now() - newest.at < FRESH_MS ? ('fresh' as const) : ('stale' as const),
          retrievedAt: new Date(newest.at).toISOString(),
        };
    return {
      version: 1,
      status,
      retrievedAt,
      bright: catalogue.bright,
      groups: snapshot.groups,
      satellites: catalogue.satellites,
    };
  }

  return {
    /** Concurrent callers share one lookup, and one slot's answer is kept in memory. */
    async current() {
      const slot = slotOf(options.now());
      if (held?.slot === slot) return held.payload;
      pending ??= build(slot)
        .then((payload) => {
          held = { slot, payload };
          return payload;
        })
        .finally(() => {
          pending = undefined;
        });
      return pending;
    },
  };
}
