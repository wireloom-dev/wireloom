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
