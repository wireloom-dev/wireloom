import { expect, test } from '@playwright/test';
import { FlowPage, LIBRARIES } from './flow-page';
import { SCENARIOS } from './scenarios';
import { url } from './settings';

for (const { library, edges } of [
  ...LIBRARIES.map((name) => ({ library: name, edges: 'svg' })),
  // The scenarios do not know the edge layer.
  { library: 'wireloom' as const, edges: 'canvas' },
]) {
  test.describe(`${library} with ${edges} edges`, () => {
    for (const scenario of SCENARIOS) {
      test(`does the scenario ${scenario.name}`, async ({ browser }) => {
        const { graph, view } = scenario;
        const flow = await FlowPage.open(browser, url, { library, size: 100, graph, view, edges });
        // Fails when the flow does not do what the scenario is about.
        const sample = await scenario.run(flow, 8);
        await expect(flow.page.locator('canvas')).toHaveCount(edges === 'canvas' && scenario.name !== 'leak' ? 1 : 0);
        await flow.close();
        for (const paint of sample.paints) expect(paint).toBeGreaterThan(0);
        for (const value of [sample.frame, sample.script, sample.heap, sample.listeners]) {
          expect(value).toBeGreaterThan(0);
        }
      });
    }
  });
}
