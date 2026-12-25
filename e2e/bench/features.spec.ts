import { expect, test } from '@playwright/test';
import { ROWS, costOf, measureFeatures, toText } from './features';
import { url } from './settings';

test.describe.configure({ mode: 'parallel' });

for (const { title, imports, leaveOut = [] } of ROWS) {
  test(`${title} is on the page it is measured on, and costs what is written down`, async ({ browser }, testInfo) => {
    test.setTimeout(120_000);
    // As many nodes as it takes for `levelOfDetail` to begin.
    const directory = testInfo.outputPath('results');
    const options = { size: 400, rounds: 1, steps: 2, only: title, directory };
    const results = await measureFeatures(browser, url, options, () => undefined);
    const { bytes = 0, costs = {} } = results.find((result) => result.title === title) ?? {};
    expect(Object.keys(costs)).toHaveLength(4 - leaveOut.length);
    for (const { without } of Object.values(costs)) expect(without).toBeGreaterThan(0);
    if (imports) expect(bytes).toBeGreaterThan(0);
  });
}

test('a cost is the median of the rounds, and nothing is found when half of them are on both sides of 0', () => {
  const pairs = (more: number[]) => more.map((by) => ({ with: 10 + by, without: 10 }));
  expect(toText(costOf(pairs([1, 2, 3])))).toBe('+2.0 (1.5 to 2.5) of 10.0');
  expect(toText(costOf(pairs([-3, -2, -1])))).toBe('-2.0 (-2.5 to -1.5) of 10.0');
  expect(toText(costOf(pairs([-2, 1, 2])))).toBe('none found (-0.5 to 1.5) of 10.0');
});
