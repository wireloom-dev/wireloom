import { expect, test } from '@playwright/test';
import { measureFeatures } from './features';
import { readOptions } from './options';
import { runBenchmark } from './run-benchmark';
import { url } from './settings';

test('measures both libraries', async ({ browser }) => {
  const options = readOptions(process.env['BENCH_OPTIONS']);
  const log = (line: string): void => {
    console.log(line);
  };
  if (options.features !== undefined) {
    const { rounds, steps, directory, features: only } = options;
    await measureFeatures(browser, url, { size: 1000, rounds, steps, only, directory }, log);
    return;
  }
  const { over } = await runBenchmark(browser, url, options, log);
  if (options.gate) expect(over, 'nothing is over its limit in budgets.json').toEqual([]);
});
