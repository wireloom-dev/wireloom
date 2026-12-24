import { expect, test } from '@playwright/test';
import { hydrate, listen } from './expect-hydrates';
import { KNOWN, expectFindings, findingsOf } from './known-findings';
import { MEASURED_PAGES, MODES, PAGES } from './pages';
import { developmentUrl } from './playwright.config';

for (const { mode, base } of MODES) {
  for (const name of PAGES) {
    test(`/${name}, ${mode}: hydrates in place`, async ({ page }) => {
      const hydration = await hydrate(page, developmentUrl + base + name);
      // What needs a measurement, such as an edge, comes with it.
      const measured = (MEASURED_PAGES as readonly string[]).includes(name);
      expectFindings(findingsOf(measured ? { ...hydration, added: [] } : hydration), KNOWN[name] ?? []);
    });
  }
}

test('a flow prints nothing at all', async ({ page }) => {
  const output = listen(page, () => true);
  await hydrate(page, `${developmentUrl}/two-flows`);
  expect(await output()).toEqual([]);
});

for (const name of ['sized', 'custom', 'headless', 'two-flows', 'components']) {
  // The build that is shipped is faster, and its first paint comes from the styles inside the page.
  test(`/${name}: nothing moves in the production build`, async ({ page }) => {
    const { problems, jumped } = await hydrate(page, `/${name}`);
    expect({ problems, jumped }).toEqual({ problems: [], jumped: [] });
    expect(await page.evaluate(() => window.watched?.shift)).toBe(0);
  });
}
