// The driver: read every case, answer each one alone with solve.js, write the answers.
//
// The harness runs `node /bot/main.ts`. Cases come from /input/cases.json (or
// MAKEFUN_INPUT_DIR outside a container) and the answers go to /output/answers.json
// (or MAKEFUN_OUTPUT_DIR), one per case, in the cases' order.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';

// V8's incremental marking off, set before solve.js is imported, so the whole run
// happens under it — the house baseline is timed with the same flag.
setFlagsFromString('--no-incremental-marking');

/** solve.js, imported by its URL (a .js module carries no types) and typed by its contract. */
const { run } = (await import(new URL('./solve.js', import.meta.url).href)) as {
  run: (input: unknown) => unknown;
};

const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const cases = JSON.parse(readFileSync(join(inDir, 'cases.json'), 'utf8')) as {
  id: string;
  input: unknown;
}[];
// Each case answered alone, nothing carried from one case to the next.
const answers: unknown[] = [];
for (const c of cases) answers.push(run(c.input));
writeFileSync(join(outDir, 'answers.json'), JSON.stringify(answers));
