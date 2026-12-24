// The skips written inside the vendored tests. Playwright learns of one only when the test runs, and a
// test whose `beforeEach` fails never gets that far, so for those the condition is read from the source.
import { readFileSync } from 'node:fs';

/** The form of every conditional skip in the vendored suite. */
const SKIP = /test\.skip\(\s*(FRAMEWORK|browserName) (===|!==) '(\w+)',\s*'([^']*)',?\s*\)/g;
/** The start of a test, or of a group of tests: what a statement inside the previous test ends at. */
const START = /^\s*test(\.describe)?\(/;

/**
 * Why a test skips itself here, `undefined` when it does not.
 *
 * @param source - the text of the spec file
 * @param line - the line the test starts at, counted from 1
 * @param browser - the browser it runs in
 */
export function declaredSkip(source: string, line: number, browser: string): string | undefined {
  const lines = source.split('\n').slice(line - 1);
  const next = lines.findIndex((text, index) => index > 0 && START.test(text));
  const body = lines.slice(0, next === -1 ? undefined : next).join('\n');
  for (const [, subject, operator, value, reason] of body.matchAll(SKIP)) {
    const actual = subject === 'FRAMEWORK' ? process.env['FRAMEWORK'] : browser;
    if ((actual === value) === (operator === '===')) return reason;
  }
  return undefined;
}

/** The skips of a spec file that `declaredSkip` cannot read, because they have another form. */
export function unreadableSkips(source: string): number {
  return [...source.matchAll(/test\.(skip|fixme)\(/g)].length - [...source.matchAll(SKIP)].length;
}

/** The text of a spec file. */
export const readSource = (path: string): string => readFileSync(path, 'utf8');
