import { expect, test } from '@playwright/test';
import { hydrate, listen } from './expect-hydrates';
import { KNOWN, expectFindings, findingsOf } from './known-findings';
import { CULLED_MEASURED_PAGES, CULLED_PAGES, MEASURED_PAGES, MODES, PAGES } from './pages';
import { developmentUrl } from './playwright.config';

for (const { mode, base } of MODES) {
  for (const name of PAGES) {
    test(`/${name}, ${mode}: hydrates in place`, async ({ page }) => {
      const hydration = await hydrate(page, developmentUrl + base + name);
      // What needs a measurement, such as an edge, comes with it.
      const measured = [...MEASURED_PAGES, ...CULLED_MEASURED_PAGES].includes(name);
      expectFindings(findingsOf(measured ? { ...hydration, added: [] } : hydration), KNOWN[name] ?? []);
    });
  }
}

for (const [names, sent] of [
  [CULLED_PAGES, true],
  [CULLED_MEASURED_PAGES, false],
] as const) {
  for (const name of names) {
    test(`/${name}: the server sends ${sent ? 'what is in view' : 'no node, for it knows no size'}`, async ({
      request,
    }) => {
      const html = await (await request.get(`/${name}`)).text();
      const count = (part: string) => [...html.matchAll(new RegExp(`class="[^"]*\\b${part}[ "]`, 'g'))].length;
      const edges = count('wl-edge');
      // Of 60 nodes, which are all there when the template declares them, and 50 edges.
      if (name !== 'culled-declared') expect(count('wl-node')).toBeLessThan(sent ? 30 : 1);
      expect(edges > 0).toBe(sent);
      expect(edges).toBeLessThan(30);
    });
  }
}

test('a flow prints nothing at all', async ({ page }) => {
  const output = listen(page, () => true);
  await hydrate(page, `${developmentUrl}/two-flows`);
  expect(await output()).toEqual([]);
});

// The build that is shipped is faster, and its first paint comes from the styles inside the page.
for (const { mode, base } of MODES) {
  for (const name of PAGES) {
    test(`/${name}, ${mode}: nothing moves in the production build`, async ({ page }) => {
      const { problems, replaced, jumped } = await hydrate(page, base + name);
      expect({ problems, replaced, jumped }).toEqual({ problems: [], replaced: [], jumped: [] });
      // Only Chromium tells it.
      expect(await page.evaluate(() => window.watched?.shift)).toBe(0);
    });
  }
}
