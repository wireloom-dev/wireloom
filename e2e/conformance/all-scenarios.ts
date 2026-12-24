import { generate } from './generate';
import type { Scenario } from './scenario';
import { families } from './scenarios';

/** `CONFORMANCE_SEEDS=100-400` looks for more than the seeds every run has. Needs the live page. */
const seeds = /^(\d+)-(\d+)$/.exec(process.env['CONFORMANCE_SEEDS'] ?? '');
const [from, to] = [Number(seeds?.[1] ?? 1), Number(seeds?.[2] ?? 40)];

/** Everything a run compares: what somebody wrote, and what the seeds make. */
export const allScenarios: Readonly<Record<string, readonly Scenario[]>> = {
  ...families,
  generated: Array.from({ length: to - from + 1 }, (_, index) => generate(from + index)),
};

/** How many scenarios the suite has, if this is the suite and not a search among other seeds. */
export const wholeSuite = seeds ? null : Object.values(allScenarios).flat().length;
