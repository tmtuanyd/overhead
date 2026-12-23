/**
 * Replaces the committed snapshot with today's data from CelesTrak: `npm run snapshot`.
 *
 * Follows https://celestrak.org/usage-policy.php: CSV, one request at a time, never sooner
 * than two hours after the last download, and nothing more after a response that is not 200.
 * Files are written only once every download has succeeded.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const ENDPOINT = 'https://celestrak.org/NORAD/elements/gp.php';
const FOLDER = new URL('../data/snapshot/', import.meta.url);
const TWO_HOURS = 2 * 60 * 60 * 1000;

/** Our group names, and the CelesTrak group each comes from. */
const GROUPS = {
  stations: 'stations',
  navigation: 'gnss',
  weather: 'weather',
  earth: 'resource',
  science: 'science',
};

const previous = JSON.parse(await readFile(new URL('meta.json', FOLDER), 'utf8'));
const age = Date.now() - Date.parse(previous.retrievedAt);
if (age < TWO_HOURS) {
  console.error('The snapshot is less than two hours old. CelesTrak has nothing newer.');
  process.exit(1);
}

async function download(group) {
  const response = await fetch(`${ENDPOINT}?GROUP=${group}&FORMAT=csv`, { redirect: 'manual' });
  if (response.status !== 200) {
    console.error(`${group}: HTTP ${response.status}. Stopping, as CelesTrak asks.`);
    console.error((await response.text()).slice(0, 500));
    process.exit(1);
  }
  const csv = (await response.text()).replaceAll('\r', '');
  console.log(`${group}: ${csv.trim().split('\n').length - 1} objects`);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  return csv;
}

/** Catalogue numbers only. Names may be quoted, so count columns from the right. */
function catalogueNumbers(csv) {
  const [header, ...lines] = csv.trim().split('\n');
  const fromRight = header.split(',').length - header.split(',').indexOf('NORAD_CAT_ID');
  return lines.map((line) => Number(line.split(',').at(-fromRight)));
}

const retrievedAt = `${new Date().toISOString().slice(0, 19)}Z`;
const active = await download('active');
const visual = await download('visual');
const groups = {};
for (const [name, source] of Object.entries(GROUPS)) {
  groups[name] = catalogueNumbers(await download(source));
}

await writeFile(new URL('active.csv.gz', FOLDER), gzipSync(active, { level: 9 }));
await writeFile(new URL('visual.csv.gz', FOLDER), gzipSync(visual, { level: 9 }));
await writeFile(new URL('meta.json', FOLDER), JSON.stringify({ retrievedAt, source: ENDPOINT, groups }));
console.log(`Snapshot of ${retrievedAt} written. Run the tests before committing it.`);
