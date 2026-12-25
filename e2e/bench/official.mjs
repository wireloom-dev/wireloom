// The measurement that counts: one commit, built once and measured twice, one run after the other. Writes the two
// reports, and comparison.md with every number of both and the table against React Flow. The aim is that no number of
// the two runs is more than 5 percent apart. Nothing else may run on the machine meanwhile.
//   node e2e/bench/official.mjs <commit>            all scenarios and sizes, about 2 hours and a half
//   node e2e/bench/official.mjs <commit> --quick    1000 nodes and 3 rounds, to try it
//   --directory <path>   where the results go, otherwise dist/bench-official/<commit>
// Afterwards: node e2e/bench/compare.mjs <directory>/run-1 <directory>/run-2 --set-limits
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { bin, root, run } from '../../tools/build/run.mjs';
import { compare, readReport } from './compare.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { quick: { type: 'boolean', default: false }, directory: { type: 'string' } },
});
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const [wanted] = positionals;
if (!wanted) stop('Which commit? node e2e/bench/official.mjs <commit>');
const commit = git('rev-parse', '--short=12', `${wanted}^{commit}`);
if (git('rev-parse', '--short=12', 'HEAD') !== commit)
  stop(`This is not ${commit}. Switch to it first: git switch --detach ${commit}`);
if (git('status', '--porcelain') !== '')
  stop('There are changed files, so the numbers would not be those of the commit.');

const directory = resolve(root, values.directory ?? `dist/bench-official/${commit}`);
const runs = [1, 2].map((number) => join(directory, `run-${number}`));
if (runs.some((path) => existsSync(path))) stop(`${directory} has results already.`);

run('pnpm run build:libs');
run(bin('ng build bench'));
for (const path of runs) {
  const from = Date.now();
  run(`node e2e/bench/run.mjs --no-build ${values.quick ? '--quick ' : ''}--directory "${path}"`);
  console.log(`${path}: ${((Date.now() - from) / 60_000).toFixed(0)} minutes`);
}
writeFileSync(join(directory, 'comparison.md'), compare(...runs.map(readReport)));
console.log(`written to ${join(directory, 'comparison.md')}`);
