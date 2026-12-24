// What somebody does before the scripts are there is not lost.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { holdScripts } from './expect-hydrates';

/** Clicks before a script has come, and then lets them come. */
async function clickEarly(page: Page, url: string, target: Locator): Promise<void> {
  const release = await holdScripts(page);
  await page.goto(url, { waitUntil: 'commit' });
  await target.click({ position: { x: 12, y: 12 } });
  await expect(page.locator('[ngh]')).not.toHaveCount(0);
  release();
  await expect(page.locator('[ngh]')).toHaveCount(0);
}

test('a click on a button of the application is replayed', async ({ page }) => {
  const button = page.getByRole('button');
  await clickEarly(page, '/', button);
  await expect(button).toHaveText('Clicked 1');
});

test('a click on a button in a toolbar is replayed once', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Tool of b' });
  await clickEarly(page, '/portals', button);
  await expect(button).toHaveText('Tool of b: 1');
});

for (const name of ['sized', 'headless', 'portals']) {
  test(`/${name}: a click on a node selects it after hydration`, async ({ page }) => {
    const node = page.locator('.wl-node').nth(1);
    await clickEarly(page, `/${name}`, node);
    await expect(node).toHaveClass(/\bselected\b/);
  });

  test(`/${name}: a click after hydration is handled exactly once`, async ({ page }) => {
    const node = page.locator('.wl-node').nth(1);
    await clickEarly(page, `/${name}`, node);
    await expect(node).toHaveClass(/\bselected\b/);
    // With this key a click adds a node or takes it away, so one that is handled twice changes nothing.
    const isMac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
    const key = isMac ? 'Meta' : 'Control';
    await page.keyboard.down(key);
    await node.click({ position: { x: 12, y: 12 } });
    await expect(node).not.toHaveClass(/\bselected\b/);
    await node.click({ position: { x: 12, y: 12 } });
    await expect(node).toHaveClass(/\bselected\b/);
    await page.keyboard.up(key);
  });
}
