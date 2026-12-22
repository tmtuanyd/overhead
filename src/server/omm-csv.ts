import type { ElementRow } from '@/core/elements';
import { elementRowSchema } from './contract';

const COLUMNS = [
  'NORAD_CAT_ID',
  'OBJECT_NAME',
  'OBJECT_ID',
  'EPOCH',
  'MEAN_MOTION',
  'ECCENTRICITY',
  'INCLINATION',
  'RA_OF_ASC_NODE',
  'ARG_OF_PERICENTER',
  'MEAN_ANOMALY',
  'BSTAR',
  'MEAN_MOTION_DOT',
  'MEAN_MOTION_DDOT',
] as const;

const TEXT_COLUMNS: ReadonlySet<string> = new Set(['OBJECT_NAME', 'OBJECT_ID', 'EPOCH']);

/** Splits one CSV line, honouring double quotes. OMM fields never contain line breaks. */
export function splitCsvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

export interface ParsedElements {
  readonly rows: ElementRow[];
  readonly rejected: number;
}

/**
 * Parses CelesTrak's OMM CSV. Columns are found by name, so a new or moved column does not
 * break it. A bad row is dropped and counted; the caller decides how many are too many.
 */
export function parseOmmCsv(csv: string): ParsedElements {
  const lines = csv.split(/\r?\n/).filter((line) => line !== '');
  const header = splitCsvLine(lines[0] ?? '');
  const indexes = COLUMNS.map((column) => header.indexOf(column));
  const missing = COLUMNS.filter((_, i) => indexes[i] === -1);
  if (missing.length > 0) throw new Error(`Missing columns: ${missing.join(', ')}`);

  const rows: ElementRow[] = [];
  let rejected = 0;
  for (const line of lines.slice(1)) {
    const fields = splitCsvLine(line);
    const candidate = COLUMNS.map((column, i) => {
      const text = (fields[indexes[i]] ?? '').trim();
      if (TEXT_COLUMNS.has(column)) return text;
      return text === '' ? NaN : Number(text);
    });
    const result = elementRowSchema.safeParse(candidate);
    if (result.success) rows.push(result.data);
    else rejected++;
  }
  return { rows, rejected };
}
