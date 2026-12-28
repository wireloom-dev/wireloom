// What somebody does before the scripts are there is not lost.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { arriveSlowly, holdScripts, listen } from './expect-hydrates';
import { developmentUrl } from './playwright.config';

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

// Each additional component, in a flow of the kit and in a headless one. A background cannot be clicked itself: the click
// goes to the pane in front of it.
for (const name of ['components', 'headless-components']) {
  test(`/${name}: a click on the controls is replayed`, async ({ page }) => {
    const button = page.locator('.angular-flow__controls-zoomout').first();
    const width = async () => (await page.locator('.wl-node').first().boundingBox())?.width ?? NaN;
    const release = await holdScripts(page);
    await page.goto(`/${name}`, { waitUntil: 'commit' });
    const before = await width();
    await button.click();
    release();
    await expect.poll(width).toBeCloseTo(before / 1.2, 0);
    // The view was fitted on the server. What is measured now does not take the click back.
    for (let frame = 0; frame < 10; frame++) await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await width()).toBeCloseTo(before / 1.2, 0);
  });

  test(`/${name}: a click on the resizer of a node selects the node`, async ({ page }) => {
    const target = page.locator('.wl-node', { has: page.locator('wl-node-resizer') });
    const release = await holdScripts(page);
    await page.goto(`/${name}`, { waitUntil: 'commit' });
    await target.locator('.angular-flow__resize-control.handle.bottom.right').click();
    release();
    await expect(target).toHaveClass(/\bselected\b/);
  });
}

test('/components: a click on the pane, over the background, is replayed', async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto('/components', { waitUntil: 'commit' });
  await expect(page.locator('output')).toBeVisible();
  await page.mouse.click(400, 90);
  release();
  await expect(page.locator('output')).toHaveText('heard: pane');
});

for (const [name, tool] of [
  ['portals', 'Tool of a-c'],
  ['headless-components', 'Tool of the edge'],
] as const) {
  test(`/${name}: a click in an edge toolbar is replayed`, async ({ page }) => {
    const button = page.getByRole('button', { name: tool });
    await clickEarly(page, `/${name}`, button);
    await expect(button).toHaveText(`${tool}: 1`);
  });
}

for (const [at, which] of ['first', 'second'].entries()) {
  test(`/components: a click on the ${which} minimap is replayed for that one`, async ({ page }) => {
    await clickEarly(page, '/components', page.locator('.angular-flow__minimap').nth(at));
    await expect(page.locator('output')).toHaveText(`heard: ${which}`);
  });
}

// Somebody who sees a button can click it, also while the rest of the page is still on its way. The development build
// also says when a path of the hydration is wrong.
for (const [name, tool] of [
  ['portals', 'Tool of b'],
  ['headless-components', 'Tool of the edge'],
  ['deferred-parts', 'Tool of a'],
  ['deferred-headless-parts', 'Tool of one'],
] as const) {
  test(`/${name}: a click while the page still arrives is replayed`, async ({ page }) => {
    const slow = await arriveSlowly(developmentUrl);
    try {
      await page.goto(`${slow.url}/${name}`, { waitUntil: 'commit' });
      const button = page.getByRole('button', { name: `${tool}:` });
      await button.click();
      expect(await page.evaluate(() => document.readyState)).toBe('loading');
      const problems = listen(page);
      slow.finish();
      await expect(button).toHaveText(`${tool}: 1`);
      expect(await problems()).toEqual([]);
    } finally {
      slow.close();
    }
  });
}
