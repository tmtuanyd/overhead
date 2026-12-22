import type { ElementRow } from '@/core/elements';
import type { Logger } from './log';
import { parseOmmCsv } from './omm-csv';

/**
 * CelesTrak's rules (https://celestrak.org/usage-policy.php): use FORMAT=csv, ask for
 * compression, download only what is needed and only once per two-hourly update, and stop
 * on any response other than 200 so that a person can look into it.
 */
const ENDPOINT = 'https://celestrak.org/NORAD/elements/gp.php';
const TIMEOUT_MS = 20_000;

/** Below these, a 200 response is more likely to be an error page than a small catalogue. */
const MINIMUM_ROWS = { active: 5_000, visual: 50 } as const;
const MAXIMUM_REJECTED = 0.02;

export interface Catalogue {
  /** Active satellites plus the bright rocket bodies and dead satellites, without duplicates. */
  readonly satellites: ElementRow[];
  readonly bright: number[];
}

export class UpstreamError extends Error {}

export function mergeCatalogue(active: ElementRow[], visual: ElementRow[]): Catalogue {
  const known = new Set(active.map((row) => row[0]));
  return {
    satellites: [...active, ...visual.filter((row) => !known.has(row[0]))],
    bright: visual.map((row) => row[0]),
  };
}

async function download(
  group: keyof typeof MINIMUM_ROWS,
  fetcher: typeof fetch,
  log: Logger,
): Promise<ElementRow[]> {
  const started = performance.now();
  const response = await fetcher(`${ENDPOINT}?GROUP=${group}&FORMAT=csv`, {
    cache: 'no-store',
    // A redirect means our address is out of date. Following it would hide that.
    redirect: 'manual',
    headers: { Accept: 'text/csv', 'Accept-Encoding': 'gzip, br' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status !== 200) throw new UpstreamError(`${group}: HTTP ${response.status}`);
  const text = await response.text();
  const { rows, rejected } = parseOmmCsv(text);
  log.info('upstream.downloaded', {
    group,
    bytes: text.length,
    rows: rows.length,
    rejected,
    ms: Math.round(performance.now() - started),
  });
  if (rows.length < MINIMUM_ROWS[group]) {
    throw new UpstreamError(`${group}: only ${rows.length} valid rows`);
  }
  if (rejected / (rows.length + rejected) > MAXIMUM_REJECTED) {
    throw new UpstreamError(`${group}: ${rejected} rows failed validation`);
  }
  return rows;
}

/** One request at a time, and none after a failure. */
export async function downloadCatalogue(fetcher: typeof fetch, log: Logger): Promise<Catalogue> {
  const active = await download('active', fetcher, log);
  const visual = await download('visual', fetcher, log);
  return mergeCatalogue(active, visual);
}
