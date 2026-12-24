// Decides whether a run with pending tests passes, and prints where parity stands: a line per vendored
// spec file, or every test with PARITY_REPORT=1 (`pnpm e2e:parity --report`).
import { relative } from 'node:path';
import type { FullResult, Reporter, Suite, TestCase, TestError } from '@playwright/test/reporter';
import { declaredSkip, readSource } from './declared-skips';
import { SEPARATOR, reporting, type ProjectMetadata } from './projects';

type Status = 'passing' | 'pending' | 'skipped' | 'failing';

interface Row {
  readonly file: string;
  readonly title: string;
  readonly browser: string;
  readonly status: Status;
  /** Why upstream skips the test, or that a pending one passes. */
  readonly note: string;
}

const PASSES = 'passes, not listed yet';

export default class RatchetReporter implements Reporter {
  private suite: Suite | undefined;
  private errors = 0;

  printsToStdio(): boolean {
    return true;
  }

  onBegin(_config: unknown, suite: Suite): void {
    this.suite = suite;
  }

  onError(error: TestError): void {
    this.errors += 1;
    console.error(textOf(error));
  }

  onEnd(result: FullResult): Promise<{ status: FullResult['status'] } | undefined> {
    const tests = this.suite?.allTests() ?? [];
    const broken = tests.filter((test) => metadataOf(test).kind !== 'pending' && !isFine(test));
    this.print(tests.filter((test) => metadataOf(test).kind !== 'own').map(rowOf));
    for (const test of broken) this.printFailure(test);

    const own = tests.filter((test) => metadataOf(test).kind === 'own');
    if (own.length > 0)
      console.log(`Our own specs: ${String(own.filter(isFine).length)} of ${String(own.length)} pass.`);

    if (broken.length > 0) return Promise.resolve({ status: 'failed' });
    // What is left failed because of pending tests only, unless something broke outside of any test.
    return Promise.resolve(result.status === 'failed' && this.errors === 0 ? { status: 'passed' } : undefined);
  }

  private print(rows: readonly Row[]): void {
    if (rows.length === 0) return;
    const browsers = [...new Set(rows.map(({ browser }) => browser))];
    console.log(`\nUpstream suite (${browsers.join(', ')})\n`);
    for (const [file, inFile] of groupBy(rows, ({ file }) => file)) {
      console.log(`${file.padEnd(32)}${countsOf(inFile)}`);
      if (!reporting) continue;
      for (const [line, same] of groupBy(inFile, ({ status, title, note }) => describe(status, title, note))) {
        const where = same.map(({ browser }) => browser);
        console.log(`  ${line}${where.length < browsers.length ? ` [${where.join(', ')}]` : ''}`);
      }
      console.log('');
    }
    console.log(`${'total'.padEnd(32)}${countsOf(rows)}`);
    const unlisted = new Set(rows.filter(({ note }) => note === PASSES).map(({ file, title }) => file + title)).size;
    if (unlisted > 0) console.log(`${String(unlisted)} pending tests pass but are not listed in e2e/parity/passing.`);
  }

  private printFailure(test: TestCase): void {
    const { kind, browser } = metadataOf(test);
    const { file, title } = pathOf(test);
    const what = kind === 'required' ? 'listed in e2e/parity/passing, and does not pass' : 'fails';
    console.error(`\n${file}${SEPARATOR}${title} [${browser}]: ${what}`);
    const last = test.results.at(-1);
    if (!last || last.status === 'skipped') console.error('It did not run.');
    for (const error of last?.errors ?? []) console.error(textOf(error));
    for (const { name, path } of last?.attachments ?? []) if (path) console.error(`${name}: ${path}`);
  }
}

function metadataOf(test: TestCase): ProjectMetadata {
  return test.parent.project()?.metadata as ProjectMetadata;
}

function pathOf(test: TestCase): { file: string; title: string } {
  const file = relative(test.parent.project()?.testDir ?? '', test.location.file).replaceAll('\\', '/');
  // The root, the project and the file come before the describe blocks.
  return { file, title: test.titlePath().slice(3).join(SEPARATOR) };
}

/** Why the source of a test skips it here; `undefined` when it does not. */
function skipReason(test: TestCase): string | undefined {
  if (test.outcome() !== 'skipped') return undefined;
  const annotation = test.annotations.find(({ type }) => type === 'skip');
  return annotation && (annotation.description ?? 'no reason given');
}

/** Passed, on the second attempt too, or skipped by its source. A test that never ran is not fine. */
function isFine(test: TestCase): boolean {
  return ['expected', 'flaky'].includes(test.outcome()) || skipReason(test) !== undefined;
}

function rowOf(test: TestCase): Row {
  const { kind, browser } = metadataOf(test);
  const reason =
    skipReason(test) ??
    (kind === 'pending' ? declaredSkip(readSource(test.location.file), test.location.line, browser) : undefined);
  const at = { ...pathOf(test), browser };
  if (reason !== undefined) return { ...at, status: 'skipped', note: reason };
  if (kind === 'required') return { ...at, status: isFine(test) ? 'passing' : 'failing', note: '' };
  return { ...at, status: 'pending', note: isFine(test) ? PASSES : '' };
}

const describe = (status: Status, title: string, note: string): string =>
  `${status.padEnd(8)}${title}${note && ` (${note})`}`;

function countsOf(rows: readonly Row[]): string {
  const count = (status: Status): number => rows.filter((row) => row.status === status).length;
  const failing = count('failing');
  const counts = (['passing', 'pending', 'skipped'] as const).map(
    (name) => `${String(count(name)).padStart(4)} ${name}`,
  );
  return [...counts, ...(failing > 0 ? [`${String(failing).padStart(4)} FAILING`] : [])].join('');
}

function groupBy<Item>(items: readonly Item[], keyOf: (item: Item) => string): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

const textOf = (error: TestError): string =>
  [error.stack ?? error.message ?? error.value, error.snippet].filter(Boolean).join('\n');
