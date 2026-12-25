// The benchmark: builds both applications, measures them in turns, and writes a report with the budgets and the
// changes since the previous run to dist/bench-results. Close other programs first.
//   node e2e/bench/run.mjs                                    everything, about 70 minutes
//   node e2e/bench/run.mjs --quick                            1000 nodes, 3 rounds
//   node e2e/bench/run.mjs --scenarios drag-one,pan --sizes 1000,5000 --rounds 5 --steps 40
//   node e2e/bench/run.mjs --scenarios first-render,replace-all --latency-sizes 30   how long until new nodes are seen
//   node e2e/bench/run.mjs --edges canvas                     another edge layer (apps/bench/src/app/app.config.ts)
//   node e2e/bench/run.mjs --features                         what each opt-in feature costs, 1000 nodes
//   node e2e/bench/run.mjs --features --only routed --rounds 5   the ones with this word in their title
//   --no-build   measure what is in dist
//   node e2e/bench/run.mjs --gate                             fails when something is over its limit (budgets.json)
//   --directory <path>   where the reports go
import { parseArgs } from 'node:util';
import { bin, run } from '../../tools/build/run.mjs';

const { values } = parseArgs({
  options: {
    quick: { type: 'boolean', default: false },
    scenarios: { type: 'string' },
    sizes: { type: 'string' },
    rounds: { type: 'string' },
    steps: { type: 'string' },
    'latency-sizes': { type: 'string' },
    edges: { type: 'string' },
    directory: { type: 'string' },
    features: { type: 'boolean', default: false },
    only: { type: 'string', default: '' },
    'no-build': { type: 'boolean', default: false },
    gate: { type: 'boolean', default: false },
  },
});

const list = (text) => text?.split(',');
// JSON leaves out what is undefined, and the defaults of options.ts fill it in.
const options = {
  ...(values.quick && { sizes: [1000], rounds: 3 }),
  ...(values.gate && { gate: true, rounds: 3, latencySizes: [] }),
  scenarios: list(values.scenarios),
  ...(values.sizes && { sizes: list(values.sizes).map(Number) }),
  ...(values.rounds && { rounds: Number(values.rounds) }),
  ...(values['latency-sizes'] && { latencySizes: list(values['latency-sizes']).map(Number) }),
  steps: values.steps && Number(values.steps),
  edges: values.edges,
  directory: values.directory,
  ...(values.features && { features: values.only }),
};

if (!values['no-build']) {
  run('pnpm run build:libs');
  run(bin('ng build bench'));
  if (values.features) run(bin('ng build bench --configuration production,features'));
}
run(bin('playwright test -c e2e/bench/measure.config.ts'), { BENCH_OPTIONS: JSON.stringify(options) });
