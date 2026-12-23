/**
 * Fails when the JavaScript sent to browsers outgrows its budget. Run after `next build`.
 * Counts every client file, including the ones loaded later: the globe and both workers.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = Number(process.argv[2]);
const root = join('.next', 'static');
const files = readdirSync(root, { recursive: true })
  .map(String)
  .filter((file) => file.endsWith('.js'))
  .map((file) => ({ file, kb: gzipSync(readFileSync(join(root, file))).length / 1024 }))
  .sort((a, b) => b.kb - a.kb);
const total = files.reduce((sum, { kb }) => sum + kb, 0);

for (const { file, kb } of files.slice(0, 8)) console.log(`${kb.toFixed(1).padStart(7)} KB  ${file}`);
console.log(`${total.toFixed(1).padStart(7)} KB  total, compressed (budget ${BUDGET_KB} KB)`);
if (total > BUDGET_KB) process.exitCode = 1;
