// Puts reports of the benchmark beside each other. Each argument is a report (.json) or a directory, of which the
// newest report counts.
//   node e2e/bench/compare.mjs <run> <run>                 every number of two runs of the same code
//   node e2e/bench/compare.mjs <run> [<run>] --set-limits  writes the ratios to React Flow into budgets.json
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { bin, run } from '../../tools/build/run.mjs';
import { toComparison, toReferenceTable, withMeasured } from './report.ts';

const budgetsFile = join(import.meta.dirname, 'budgets.json');

/** The report in a file, or the newest one in a directory. The names start with the date. */
export function readReport(path) {
  if (!statSync(path).isDirectory()) return JSON.parse(readFileSync(path, 'utf8'));
  const last = readdirSync(path)
    .filter((name) => /^\d{4}-.*\.json$/.test(name))
    .sort()
    .at(-1);
  if (!last) throw new Error(`There is no report in ${path}.`);
  return JSON.parse(readFileSync(join(path, last), 'utf8'));
}

/** The comparison of two runs, and both of them against React Flow. */
export function compare(first, second) {
  const runs = [first, second];
  return [
    toComparison(first, second).trimEnd(),
    '## Against React Flow',
    'The mean of the two ratios. **Bold**: React Flow is ahead. "on a screen" is the time to paint with the frame rate of a screen.',
    `### Processor time of a step\n\n${toReferenceTable(runs, 'frame')}`,
    `### Time to paint\n\n${toReferenceTable(runs, 'paint')}`,
    `### Heap\n\n${toReferenceTable(runs, 'heap')}\n`,
  ].join('\n\n');
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'set-limits': { type: 'boolean', default: false } },
  });
  const runs = positionals.map((path) => readReport(resolve(path)));
  if (values['set-limits'] && runs.length > 0) {
    const budgets = withMeasured(JSON.parse(readFileSync(budgetsFile, 'utf8')), runs);
    writeFileSync(budgetsFile, JSON.stringify(budgets, null, 2));
    run(bin('prettier --write e2e/bench/budgets.json'));
  } else if (runs.length === 2) {
    console.log(compare(...runs));
  } else {
    console.error('Two reports, or --set-limits with one or two.');
    process.exit(1);
  }
}
