import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defaults } from './options';
import { runBenchmark } from './run-benchmark';
import { url } from './settings';

test('measures both libraries, writes the report, and compares it with the one before', async ({
  browser,
}, testInfo) => {
  const directory = testInfo.outputPath('results');
  const options = { ...defaults, sizes: [100], scenarios: ['pan'], rounds: 2, steps: 4, directory };
  const log: string[] = [];
  const run = () => runBenchmark(browser, url, options, (line) => log.push(line));

  const first = await run();
  expect(first.report.cells.map(({ library, rounds }) => [library, rounds])).toEqual([
    ['wireloom', 2],
    ['react-flow', 2],
  ]);
  expect(first.report.commit).toMatch(/^[0-9a-f]{12}$/);
  expect(first.report.browser).toContain(browser.version());
  expect(first.markdown).toContain('There is no previous run.');

  const second = await run();
  expect(second.markdown).toContain(`${first.report.date}, commit ${first.report.commit}`);
  expect(second.markdown).not.toContain('Not comparable');

  const files = readdirSync(directory);
  expect(files.filter((name) => name.endsWith('.json'))).toHaveLength(2);
  const markdown = files.filter((name) => name.endsWith('.md')).sort();
  expect(readFileSync(join(directory, markdown[1] ?? ''), 'utf8')).toBe(second.markdown);
  expect(log).toHaveLength(6);
});

test('measures how long new nodes are waited for, at sizes of its own', async ({ browser }, testInfo) => {
  const scenarios = ['first-render', 'pan', 'replace-all'];
  const directory = testInfo.outputPath('results');
  const options = { ...defaults, sizes: [100], latencySizes: [30], scenarios, rounds: 1, steps: 4, directory };
  const { report, markdown } = await runBenchmark(browser, url, options, () => undefined);
  expect(report.latency?.map(({ scenario, size, library, rounds }) => [scenario, size, library, rounds])).toEqual([
    ['first-render', 30, 'wireloom', 3],
    ['first-render', 30, 'react-flow', 3],
    ['replace-all', 30, 'wireloom', 3],
    ['replace-all', 30, 'react-flow', 3],
  ]);
  for (const { paint, hiddenFrames } of report.latency ?? []) {
    expect(paint).toBeGreaterThan(0);
    expect(hiddenFrames).toBe(0);
  }
  expect(markdown).toContain('Until new nodes are seen');
});
