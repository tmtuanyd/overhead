import { gunzipSync, gzipSync } from 'node:zlib';

import { unstable_cache } from 'next/cache';

import { downloadCatalogue } from './celestrak';
import {
  createElementsService,
  recordSlot,
  type SlotMemory,
  type SlotRecord,
} from './elements-service';
import { log } from './log';
import { loadSnapshot } from './snapshot';

/**
 * Wires the service to Next.js. `unstable_cache` rather than `use cache`: its entries are
 * shared between instances and survive restarts and deployments, so releasing a new version
 * does not cost CelesTrak another download. See docs/adr/0002.
 */
const RETENTION_SECONDS = 3 * 24 * 60 * 60;

/** The shared cache takes 2 MB an entry; the catalogue is about 2.2 MB as JSON, 1.2 MB packed. */
const pack = (record: SlotRecord): string => gzipSync(JSON.stringify(record)).toString('base64');
const unpack = (text: string): SlotRecord =>
  JSON.parse(gunzipSync(Buffer.from(text, 'base64')).toString('utf8')) as SlotRecord;

const packedSlot = unstable_cache(
  async (slot: number) =>
    pack(await recordSlot(slot, Date.now, () => downloadCatalogue(fetch, log), log)),
  ['celestrak-slot-v1'],
  { revalidate: RETENTION_SECONDS },
);

/**
 * Development and tests read the snapshot, so that saving a file cannot download anything.
 * OVERHEAD_SOURCE=live or snapshot overrides that. No variable is needed in production.
 */
const source =
  process.env.OVERHEAD_SOURCE ?? (process.env.NODE_ENV === 'production' ? 'live' : 'snapshot');

const memory: SlotMemory =
  source === 'live'
    ? async (slot) => unpack(await packedSlot(slot))
    : async () => ({ kind: 'unused' });

export const elementsService = createElementsService({ memory, snapshot: loadSnapshot, now: Date.now });
