import { expect, test } from '@playwright/test';
import { readOptions } from './options';
import { runBenchmark } from './run-benchmark';
import { url } from './settings';

test('measures both libraries', async ({ browser }) => {
  const options = readOptions(process.env['BENCH_OPTIONS']);
  const { budgetsMet } = await runBenchmark(browser, url, options, (line) => {
    console.log(line);
  });
  if (options.strict) expect(budgetsMet, 'every budget is met').toBe(true);
});
