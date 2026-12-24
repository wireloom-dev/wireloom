import type { Browser } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { toTrace, type Recording } from './recording';
import { record, type Trace } from './replay';
import type { Scenario } from './scenario';

/**
 * Where the React Flow side comes from (decision D11), chosen with `CONFORMANCE_REFERENCE`:
 *
 * - `live`, the default: the page with the published package runs for every scenario.
 * - `recorded`: the recordings in `fixtures/` take its place.
 * - `record`: the page runs, and the recordings are written anew when the suite is through.
 */
export const REFERENCE = (() => {
  const chosen = process.env['CONFORMANCE_REFERENCE'] ?? 'live';
  if (chosen === 'live' || chosen === 'recorded' || chosen === 'record') return chosen;
  throw new Error(`CONFORMANCE_REFERENCE is live, recorded or record, and not "${chosen}".`);
})();

export const FIXTURES = join(import.meta.dirname, 'fixtures');

/** One file for each family, with one recording in a line. */
export const fileOf = (family: string): string => join(FIXTURES, `${family.replaceAll(/\W+/g, '-')}.jsonl`);

/** The package the React page is built with. The version is pinned there. */
export function reactFlowVersion(): string {
  const file = join(import.meta.dirname, '../../apps/reference/package.json');
  const { dependencies } = JSON.parse(readFileSync(file, 'utf8')) as { dependencies: Record<string, string> };
  return `@xyflow/react ${String(dependencies['@xyflow/react'])}`;
}

export function readRecordings(family: string): readonly Recording[] {
  const file = fileOf(family);
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Recording);
}

/** What React Flow does with a scenario. */
export async function reactTrace(browser: Browser, origin: string, family: string, scenario: Scenario): Promise<Trace> {
  if (REFERENCE !== 'recorded') return record(browser, origin, scenario);
  const recording = readRecordings(family).find((other) => other.scenario.name === scenario.name);
  // The scenario as it would be written to a file: without what is undefined.
  if (!recording || !isDeepStrictEqual(recording.scenario, JSON.parse(JSON.stringify(scenario)))) {
    throw new Error(`There is no recording of "${scenario.name}" as it is now. Run with CONFORMANCE_REFERENCE=record.`);
  }
  return toTrace(recording);
}
