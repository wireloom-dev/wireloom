import { LATENCY_SIZES, SCENARIOS, SIZES } from './scenarios';

/** What `run.mjs` hands over in `BENCH_OPTIONS`. */
export interface Options {
  readonly sizes: readonly number[];
  readonly scenarios: readonly string[];
  /** How many pages of each library are measured per scenario and size. */
  readonly rounds: number;
  /** The sizes at which `LATENCY` is measured. */
  readonly latencySizes: readonly number[];
  /** Measured pointer moves per page. */
  readonly steps: number;
  readonly edges: string;
  /** Whether a budget that is not met fails the run. */
  readonly strict: boolean;
  /** Where the reports are, and the previous one is looked for. */
  readonly directory: string;
}

export const defaults: Options = {
  sizes: SIZES,
  scenarios: SCENARIOS.map(({ name }) => name),
  rounds: 7,
  latencySizes: LATENCY_SIZES,
  steps: 40,
  edges: 'svg',
  strict: false,
  directory: 'dist/bench-results',
};

/** The options from the environment, the rest by default. */
export function readOptions(json: string | undefined): Options {
  const options: Options = { ...defaults, ...(JSON.parse(json ?? '{}') as Partial<Options>) };
  const unknown = options.scenarios.filter((name) => !defaults.scenarios.includes(name));
  if (unknown.length > 0) {
    throw new Error(`There is no scenario ${unknown.join(', ')}. There are: ${defaults.scenarios.join(', ')}.`);
  }
  for (const value of [...options.sizes, ...options.latencySizes, options.rounds, options.steps]) {
    if (!Number.isInteger(value) || value < 1) throw new Error('Sizes, rounds and steps are positive whole numbers.');
  }
  return options;
}
