// Every page of the examples application, served by the server of the fixture (plan/icr/WP-331-examples-ssr.md).
import { expect, test } from '@playwright/test';
import { hydrate, listen } from './expect-hydrates';
import { KNOWN, expectFindings, findingsOf } from './known-findings';
import { EXAMPLES } from './pages';
import { developmentUrl } from './playwright.config';

const hasWebgl = () => document.createElement('canvas').getContext('webgl2') !== null;

test('the registry has pages', () => {
  expect(EXAMPLES.length).toBeGreaterThan(40);
});

for (const name of EXAMPLES) {
  test(`/${name}: its nodes come from the server, and it hydrates in place and in silence`, async ({
    page,
    context,
  }) => {
    const output = listen(page, () => true);
    const { problems, replaced, twice } = await hydrate(page, `${developmentUrl}/${name}`);
    const nodes = await page.evaluate(() => {
      const isNode = (element: Element) => element.matches('.wl-node');
      return {
        sent: window.watched?.elements.filter(isNode).length,
        now: document.querySelectorAll('.wl-node').length,
      };
    });
    const found = [
      ...findingsOf({ problems, replaced, twice }),
      ...(await output()).filter((one) => !problems.includes(one)).map((one) => `prints: ${one}`),
      // A page without nodes, or with hidden ones only, has none in both.
      ...(nodes.sent === nodes.now ? [] : [`${String(nodes.sent)} nodes from the server, ${String(nodes.now)} now`]),
    ];
    // The machine may have no WebGL, and Firefox says so. The layer then draws in another way.
    const noWebgl = found.filter((one) => one.includes('Failed to create WebGL context'));
    // Asked in a page of its own: here Firefox would say it once more, to a test that is over by then.
    if (noWebgl.length > 0) expect(await (await context.newPage()).evaluate(hasWebgl)).toBe(false);
    expectFindings(
      found.filter((one) => !noWebgl.includes(one)),
      KNOWN[name] ?? [],
    );
  });
}
