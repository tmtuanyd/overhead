import { describe, expect, it, vi } from 'vitest';

import { downloadCatalogue, type Catalogue } from '@/server/celestrak';
import { elementsPayload } from '@/server/contract';
import {
  createElementsService,
  recordSlot,
  SLOT_MS,
  slotOf,
  type SlotRecord,
} from '@/server/elements-service';
import type { Logger } from '@/server/log';
import { parseOmmCsv, splitCsvLine } from '@/server/omm-csv';
import { loadSnapshot } from '@/server/snapshot';

const HOUR = 3_600_000;
const quiet: Logger = { info: () => {}, error: () => {} };
const HEADER =
  'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT';
const line = (id: number, eccentricity = '.0003'): string =>
  `SAT ${id},1998-067A,2026-12-22T05:18:10.569024,15.49,${eccentricity},51.6,10,20,30,0,U,${id},999,1,.1E-3,.1E-4,0`;
const csv = (count: number, bad = 0): string =>
  [
    HEADER,
    ...Array.from({ length: count }, (_, i) => line(i + 1)),
    ...Array.from({ length: bad }, (_, i) => line(900_000 + i, '1.5')),
  ].join('\n');

describe('OMM CSV', () => {
  it('reads elements, including six-digit catalogue numbers and CelesTrak exponents', () => {
    const { rows, rejected } = parseOmmCsv(`${HEADER}\r\n${line(101527)}\r\n`);
    expect(rejected).toBe(0);
    expect(rows[0][0]).toBe(101527);
    expect(rows[0][3]).toBe('2026-12-22T05:18:10.569024');
    expect(rows[0][10]).toBeCloseTo(1e-4);
  });

  it('drops impossible and incomplete rows and counts them', () => {
    const { rows, rejected } = parseOmmCsv(`${csv(3, 1)}\nTRUNCATED,1998`);
    expect(rows).toHaveLength(3);
    expect(rejected).toBe(2);
  });

  it('refuses a file without the expected columns', () => {
    expect(() => parseOmmCsv('<html>Blocked</html>')).toThrow(/Missing columns/);
  });

  it('honours quotes', () => {
    expect(splitCsvLine('"A, ""B""",2')).toEqual(['A, "B"', '2']);
  });
});

describe('download from CelesTrak', () => {
  const reply = (body: string, status = 200) => new Response(body, { status });

  it('merges bright objects that are not on the active list', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(reply(csv(5000)))
      .mockResolvedValueOnce(reply([HEADER, ...Array.from({ length: 60 }, (_, i) => line(4990 + i))].join('\n')));
    const catalogue = await downloadCatalogue(fetcher, quiet);
    expect(catalogue.satellites).toHaveLength(5049);
    expect(catalogue.bright).toHaveLength(60);
  });

  it('stops after the first response that is not 200', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(reply('GP data has not updated', 403));
    await expect(downloadCatalogue(fetcher, quiet)).rejects.toThrow('HTTP 403');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not accept a suspiciously small or damaged catalogue', async () => {
    const small = vi.fn<typeof fetch>().mockResolvedValue(reply(csv(10)));
    await expect(downloadCatalogue(small, quiet)).rejects.toThrow('only 10 valid rows');
    const damaged = vi.fn<typeof fetch>().mockResolvedValue(reply(csv(5000, 500)));
    await expect(downloadCatalogue(damaged, quiet)).rejects.toThrow('failed validation');
  });
});

describe('when CelesTrak may be asked', () => {
  const catalogue: Catalogue = { satellites: parseOmmCsv(csv(1)).rows, bright: [1] };

  /** Several server instances sharing one cache, with a clock the test moves. */
  function world(instances = 1) {
    let time = Date.UTC(2030, 0, 1, 0, 0, 0);
    const requests: number[] = [];
    let online = true;
    const cache = new Map<number, Promise<SlotRecord>>();
    const download = async (): Promise<Catalogue> => {
      requests.push(time);
      if (!online) throw new Error('HTTP 503');
      return catalogue;
    };
    const memory = (slot: number): Promise<SlotRecord> => {
      const known = cache.get(slot) ?? recordSlot(slot, () => time, download, quiet);
      cache.set(slot, known);
      return known;
    };
    const create = () => createElementsService({ memory, snapshot: loadSnapshot, now: () => time });
    const services = Array.from({ length: instances }, create);
    return {
      requests,
      services,
      create,
      setOnline: (value: boolean) => void (online = value),
      advance: (ms: number) => void (time += ms),
    };
  }

  it('asks once for many simultaneous visitors', async () => {
    const { services, requests } = world(3);
    const answers = await Promise.all(
      Array.from({ length: 60 }, (_, i) => services[i % 3].current()),
    );
    expect(requests).toHaveLength(1);
    expect(answers.every((a) => a.status === 'fresh')).toBe(true);
  });

  it('keeps every two requests at least two hours apart, with steady traffic and restarts', async () => {
    const { requests, create, advance } = world();
    for (let minute = 0; minute < 48 * 60; minute += 7) {
      await create().current();
      advance(7 * 60_000);
    }
    const gaps = requests.slice(1).map((time, i) => time - requests[i]);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(2 * HOUR);
    expect(requests.length).toBeLessThanOrEqual(12);
  });

  it('does not retry a failure early, and serves the last good data meanwhile', async () => {
    const { services, requests, setOnline, advance } = world();
    const [service] = services;
    const first = await service.current();
    setOnline(false);
    advance(2 * SLOT_MS);
    const failed = await service.current();
    await visit(service, 20);
    expect(requests).toHaveLength(2);
    expect(failed.retrievedAt).toBe(first.retrievedAt);
    expect(failed.status).toBe('fresh');

    advance(2 * SLOT_MS);
    expect((await service.current()).status).toBe('stale');
  });

  async function visit(service: { current(): Promise<unknown> }, times: number): Promise<void> {
    for (let i = 0; i < times; i++) await service.current();
  }

  it('falls back to the snapshot, and says so, once good data is a day old', async () => {
    const { services, setOnline, advance } = world();
    await services[0].current();
    setOnline(false);
    advance(26 * HOUR);
    const payload = await services[0].current();
    const snapshot = await loadSnapshot();
    expect(payload.status).toBe('snapshot');
    expect(payload.retrievedAt).toBe(snapshot.retrievedAt);
  });

  it('never reaches the network for a slot that is not the current one', async () => {
    const download = vi.fn<() => Promise<Catalogue>>();
    const now = Date.UTC(2030, 0, 1);
    const record = await recordSlot(slotOf(now) - 1, () => now, download, quiet);
    expect(record.kind).toBe('unused');
    expect(download).not.toHaveBeenCalled();
  });
});

describe('committed snapshot', () => {
  it('is a valid API payload', async () => {
    const { catalogue, groups, retrievedAt } = await loadSnapshot();
    const payload = {
      version: 1,
      status: 'snapshot',
      retrievedAt,
      bright: catalogue.bright,
      groups,
      satellites: catalogue.satellites,
    };
    expect(elementsPayload.safeParse(payload).success).toBe(true);
    expect(catalogue.satellites.length).toBeGreaterThan(15_000);
    expect(catalogue.satellites.some((row) => row[0] > 99_999)).toBe(true);
  });
});
