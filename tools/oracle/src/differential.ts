/**
 * The differential test: one generated input into a kernel function and into the pinned upstream
 * function, the results compared.
 */
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { decode, difference, encode, toSource } from './compare';
import { GOLDEN_DIR, goldenFile, readGolden, writeGolden, type GoldenCase } from './golden';

/**
 * Where the upstream result comes from: the installed package (`live`, the default) or the recorded
 * JSON (`golden`). `record` writes the recording and then compares live.
 */
export type OracleMode = 'live' | 'golden' | 'record';

/** A difference from upstream made on purpose. */
export interface Deviation<Input> {
  /** The decision that allows it, e.g. `ADR-0007`. */
  adr: string;
  /** One sentence: what differs. */
  reason: string;
  /** What our function must return, derived from the upstream result. Return `theirs` where nothing differs. */
  expect: (input: Input, theirs: unknown) => unknown;
}

/** Options of {@link differential}. */
export interface DifferentialOptions<Input> {
  /** Largest accepted absolute difference between two numbers. Default 0, exact. */
  tolerance?: number;
  /** Number of generated inputs. Default 100. */
  runs?: number;
  /** Seed of the generator. Default: derived from the name, so a run is repeatable. */
  seed?: number;
  /** Fixtures tried before the generated inputs, e.g. one printed by an earlier failure. */
  examples?: readonly Input[];
  /** A recorded difference from upstream. */
  deviation?: Deviation<Input>;
  /** Overrides the `ORACLE_MODE` environment variable, except while recording. */
  mode?: OracleMode;
  /** Where the recordings are. Default `tools/oracle/golden`. */
  goldenDir?: string;
}

type Outcome = { value: unknown } | { threw: string };

const MODES: readonly string[] = ['live', 'golden', 'record'] satisfies OracleMode[];

function modeOf(requested: OracleMode | undefined): OracleMode {
  const environment = process.env['ORACLE_MODE'] ?? 'live';
  if (!MODES.includes(environment)) {
    throw new Error(`ORACLE_MODE is "${environment}", expected ${MODES.join(', ')}`);
  }
  return environment === 'record' ? 'record' : (requested ?? (environment as OracleMode));
}

/** A stable seed for a name (FNV-1a). */
function seedOf(name: string): number {
  let hash = 0x811c9dc5;
  for (const character of name) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193);
  return hash | 0;
}

/** Runs one side on its own copy of the input: several upstream functions write into it. */
function run<Input>(fn: (input: Input) => unknown, input: Input): Outcome {
  const copy = structuredClone(input);
  try {
    return { value: fn(copy) };
  } catch (error) {
    return { threw: String(error) };
  }
}

/** Why ours does not match the upstream outcome, or `null`. Both throwing counts as a match. */
function judge<Input>(
  input: Input,
  ours: Outcome,
  theirs: Outcome,
  options: DifferentialOptions<Input>,
): string | null {
  if ('threw' in theirs) return 'threw' in ours ? null : `theirs threw ${theirs.threw}, ours did not`;
  if ('threw' in ours) return `ours threw ${ours.threw}`;
  const expected = options.deviation ? options.deviation.expect(structuredClone(input), theirs.value) : theirs.value;
  return difference(ours.value, expected, options.tolerance ?? 0);
}

function failure(name: string, input: unknown, why: string, how: string): Error {
  return new Error(
    [
      `differential "${name}" failed at ${why}`,
      how,
      'Reproduce it by adding the input to the options of the test:',
      `examples: [${toSource(input)}],`,
    ].join('\n'),
  );
}

async function compareLive<Input>(
  name: string,
  arbitrary: fc.Arbitrary<Input>,
  ours: (input: Input) => unknown,
  theirs: (input: Input) => unknown,
  options: DifferentialOptions<Input>,
  seed: number,
): Promise<void> {
  let compared = 0;
  const why = (input: Input): string | null => {
    const upstream = run(theirs, input);
    if ('value' in upstream) compared += 1;
    return judge(input, run(ours, input), upstream, options);
  };
  const reports: fc.RunDetails<[Input]>[] = [];
  let rejection: unknown;
  // A failed assertion rejects; the details say all we report.
  await fc
    .assert(
      fc.property(arbitrary, (input) => why(input) === null),
      {
        seed,
        numRuns: options.runs ?? 100,
        examples: (options.examples ?? []).map((input): [Input] => [input]),
        // Keeps the details for our own message; fast-check's own report would still throw after it.
        plugins: [() => ({ onAllRunsComplete: (details) => void reports.push(details) })],
      },
    )
    .catch((error: unknown) => (rejection = error));
  const [details] = reports;
  if (!details) throw new Error(`differential "${name}": fast-check reported nothing`, { cause: rejection });
  if (details.counterexample) {
    const [input] = details.counterexample;
    throw failure(
      name,
      input,
      why(input) ?? 'an input that no longer fails: is one side nondeterministic?',
      `seed ${String(details.seed)}, shrunk ${String(details.numShrinks)} times`,
    );
  }
  if (details.failed) throw new Error(`differential "${name}": the generator gave up, check its filters`);
  if (compared === 0) throw new Error(`differential "${name}": upstream threw for every input, nothing was compared`);
}

/** The inputs of a recording: the fixtures, then the sample the seed gives. */
async function inputsOf<Input>(
  arbitrary: fc.Arbitrary<Input>,
  options: DifferentialOptions<Input>,
  seed: number,
): Promise<Input[]> {
  return [...(options.examples ?? []), ...(await fc.sample(arbitrary, { seed, numRuns: options.runs ?? 100 }))];
}

function specPath(): string {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  return relative(root, expect.getState().testPath ?? '').replaceAll('\\', '/');
}

async function record<Input>(
  name: string,
  inputs: Input[],
  theirs: (input: Input) => unknown,
  directory: string,
  seed: number,
): Promise<void> {
  const cases: GoldenCase[] = inputs.map((input) => {
    const outcome = run(theirs, input);
    return { input: encode(input), output: 'threw' in outcome ? { threw: outcome.threw } : encode(outcome) };
  });
  await writeGolden(directory, { name, spec: specPath(), seed, cases });
}

function compareGolden<Input>(
  name: string,
  inputs: Input[],
  ours: (input: Input) => unknown,
  options: DifferentialOptions<Input>,
  directory: string,
): void {
  const golden = readGolden(goldenFile(directory, name));
  const rerecord = 'record it with: pnpm --filter @wireloom/oracle record';
  if (!golden) throw new Error(`differential "${name}": no recording, ${rerecord}`);
  const recorded = JSON.stringify(golden.cases.map((entry) => entry.input));
  if (golden.spec !== specPath() || recorded !== JSON.stringify(inputs.map(encode))) {
    throw new Error(`differential "${name}": the recording is stale, ${rerecord}`);
  }
  const failures = inputs.flatMap((input, index) => {
    const output = golden.cases[index]?.output;
    const why = judge(input, run(ours, input), decode(output) as Outcome, options);
    return why === null ? [] : [{ input, why, size: toSource(input).length }];
  });
  // A recording cannot shrink; the shortest failing case is the nearest thing to it.
  const [smallest] = failures.sort((a, b) => a.size - b.size);
  if (smallest) {
    throw failure(name, smallest.input, smallest.why, `${String(failures.length)} recorded cases differ`);
  }
}

/**
 * The comparison without the test around it: resolves when ours and theirs agree on every input,
 * rejects with a reproducible fixture when they do not. Must run inside a test.
 */
export async function verifyDifferential<Input>(
  name: string,
  arbitrary: fc.Arbitrary<Input>,
  ours: (input: Input) => unknown,
  theirs: (input: Input) => unknown,
  options: DifferentialOptions<Input> = {},
): Promise<void> {
  if (options.deviation && !/^ADR-\d{4}$/.test(options.deviation.adr)) {
    throw new Error(`differential "${name}": a deviation names its ADR, got "${options.deviation.adr}"`);
  }
  const mode = modeOf(options.mode);
  const seed = options.seed ?? seedOf(name);
  const directory = options.goldenDir ?? GOLDEN_DIR;
  if (mode === 'golden') {
    compareGolden(name, await inputsOf(arbitrary, options, seed), ours, options, directory);
    return;
  }
  if (mode === 'record') await record(name, await inputsOf(arbitrary, options, seed), theirs, directory, seed);
  await compareLive(name, arbitrary, ours, theirs, options, seed);
}

/**
 * Declares a test that feeds the same generated input to `ours` and to `theirs` and compares the
 * results. A failing input is shrunk and printed as a fixture.
 *
 * @param name - name of the test and of its recording; unique across the repository, e.g. `geometry.clamp`
 * @param arbitrary - generator of the input; plain data, several arguments as a record or tuple
 * @param ours - calls the kernel function
 * @param theirs - calls the upstream function; not called in `golden` mode
 */
export function differential<Input>(
  name: string,
  arbitrary: fc.Arbitrary<Input>,
  ours: (input: Input) => unknown,
  theirs: (input: Input) => unknown,
  options: DifferentialOptions<Input> = {},
): void {
  it(name, () => verifyDifferential(name, arbitrary, ours, theirs, options));
}
