import { expect, test } from '@playwright/test';
import { FlowPage, LIBRARIES } from './flow-page';
import { SCENARIOS } from './scenarios';
import { url } from './settings';

// A canvas leaves the edges of the selection and those inside a group to SVG, and 100 nodes have no others here.
const NEEDS_MORE = ['drag-selection', 'drag-parent'];

for (const { library, edges } of [
  ...LIBRARIES.map((name) => ({ library: name, edges: 'svg' })),
  // The scenarios do not know the edge layer.
  { library: 'wireloom' as const, edges: 'canvas' },
]) {
  test.describe(`${library} with ${edges} edges`, () => {
    for (const scenario of SCENARIOS) {
      test(`does the scenario ${scenario.name}`, async ({ browser }) => {
        const { graph, view, culled = false } = scenario;
        const size = edges === 'canvas' && NEEDS_MORE.includes(scenario.name) ? 1200 : 100;
        const flow = await FlowPage.open(browser, url, { library, size, graph, view, edges, culled });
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
