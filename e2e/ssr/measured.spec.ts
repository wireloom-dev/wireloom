// Nodes of an unknown size appear once, where they belong.
import { expect, test } from '@playwright/test';
import { compare, holdScripts, open, settle } from './expect-hydrates';
import { MEASURED_PAGES } from './pages';

for (const name of MEASURED_PAGES) {
  test(`/${name}: hidden until the first measurement, then in one place`, async ({ page }) => {
    const release = await holdScripts(page);
    // The page is not loaded before its scripts are.
    const opened = open(page, `/${name}`);
    const nodes = page.locator('.wl-node');
    await expect(nodes.first()).toBeAttached();
    await page.waitForFunction(() => (window.watched?.frames ?? 0) > 5);
    const seenBefore = await page.evaluate(() =>
      [...(window.watched?.looks.keys() ?? [])]
        .filter((element) => element.closest('.wl-node, .wl-edge, [wlportaloutlet]'))
        .map((element) => element.textContent.trim()),
    );
    expect(seenBefore).toEqual([]);

    release();
    await opened;
    for (const node of await nodes.all()) await expect(node).toBeVisible();
    await settle(page);
    const { jumped } = await compare(page);
    expect(jumped.filter((one) => /wl-(node|handle)|edge-path/.test(one))).toEqual([]);
  });
}
