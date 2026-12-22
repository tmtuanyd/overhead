import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { z } from 'zod';

import { mergeCatalogue, type Catalogue } from './celestrak';
import { elementsPayload } from './contract';
import { parseOmmCsv } from './omm-csv';

const DIRECTORY = join(process.cwd(), 'data', 'snapshot');

const metaSchema = z.object({
  retrievedAt: z.iso.datetime(),
  groups: elementsPayload.shape.groups,
});

export interface Snapshot {
  readonly retrievedAt: string;
  readonly groups: z.infer<typeof metaSchema>['groups'];
  readonly catalogue: Catalogue;
}

let cached: Promise<Snapshot> | undefined;

async function read(): Promise<Snapshot> {
  const [meta, active, visual] = await Promise.all([
    readFile(join(DIRECTORY, 'meta.json'), 'utf8'),
    readFile(join(DIRECTORY, 'active.csv.gz')),
    readFile(join(DIRECTORY, 'visual.csv.gz')),
  ]);
  const rows = (file: Buffer) => parseOmmCsv(gunzipSync(file).toString('utf8')).rows;
  return {
    ...metaSchema.parse(JSON.parse(meta)),
    catalogue: mergeCatalogue(rows(active), rows(visual)),
  };
}

/** The dated copy committed to the repository, parsed once per server process. */
export function loadSnapshot(): Promise<Snapshot> {
  cached ??= read();
  return cached;
}
