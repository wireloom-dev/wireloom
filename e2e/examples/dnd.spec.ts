import type { Page } from '@playwright/test';
import { center, drag, expect, node, nodes, open, pages, test, type Point } from './support';

pages('dnd');

const name = 'drag-and-drop';

const item = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });

/** A free place on the canvas, to the right of what is there. */
const free = async (page: Page): Promise<Point> => {
  const box = await page.locator('wire-loom').boundingBox();
  if (!box) throw new Error('not on the page');
  return { x: Math.round(box.x + box.width * 0.75), y: Math.round(box.y + box.height * 0.3) };
};

/** Where the top left corner of the newest node is. */
const added = async (page: Page): Promise<Point> => {
  const box = await nodes(page).last().boundingBox();
  return { x: box?.x ?? NaN, y: box?.y ?? NaN };
};

const near = async (page: Page, at: Point): Promise<void> => {
  await expect
    .poll(async () => {
      const { x, y } = await added(page);
      return Math.max(Math.abs(x - at.x), Math.abs(y - at.y));
    })
    .toBeLessThan(1.5);
};

test('an item dragged with the mouse lands under the pointer, also when zoomed, and is undone', async ({ page }) => {
  await open(page, name);
  const at = await free(page);
  await drag(page, await center(item(page, 'Task')), at, { hold: true });
  await expect(page.locator('wl-drag-preview')).toBeVisible();
  await page.mouse.up();
  await expect(nodes(page)).toHaveCount(3);
  await expect(page.locator('wl-drag-preview')).toHaveCount(0);
  await near(page, at);

  await page.getByRole('button', { name: 'Zoom In' }).click();
  await page.getByRole('button', { name: 'Zoom In' }).click();
  const lower = { x: at.x - 100, y: at.y + 200 };
  await drag(page, await center(item(page, 'Output')), lower);
  await expect(nodes(page)).toHaveCount(4);
  await near(page, lower);

  await page.keyboard.press(`${await mod(page)}+z`);
  await expect(nodes(page)).toHaveCount(3);
});

/** Playwright's WebKit says it is a Mac on every system, and the flow believes it. */
const mod = (page: Page) => page.evaluate(() => (navigator.userAgent.includes('Mac') ? 'Meta' : 'Control'));

test('a node dropped on the group becomes its child', async ({ page }) => {
  await open(page, name);
  const group = await node(page, 'team').boundingBox();
  if (!group) throw new Error('not on the page');
  await drag(page, await center(item(page, 'Task')), { x: group.x + 40, y: group.y + 40 });
  await expect(nodes(page)).toHaveCount(3);
  // The child moves with the group.
  const before = await added(page);
  await drag(page, { x: group.x + group.width - 20, y: group.y + group.height - 20 }, await free(page));
  await expect.poll(async () => (await added(page)).x).toBeGreaterThan(before.x + 50);
});

test('Escape and a release outside of the flow add nothing', async ({ page }) => {
  await open(page, name);
  const from = await center(item(page, 'Task'));
  await drag(page, from, await free(page), { hold: true });
  await page.keyboard.press('Escape');
  await expect(page.locator('wl-drag-preview')).toHaveCount(0);
  await page.mouse.up();
  await drag(page, from, { x: from.x, y: from.y + 250 });
  await expect(page.locator('wl-drag-preview')).toHaveCount(0);
  await expect(nodes(page)).toHaveCount(2);
});

test('Enter and Space add a node in the middle, and the next one beside it', async ({ page }) => {
  await open(page, name);
  await item(page, 'Task').focus();
  await page.keyboard.press('Enter');
  await expect(nodes(page)).toHaveCount(3);
  const first = await added(page);
  const flow = await center(page.locator('wire-loom'));
  expect(Math.abs(first.x - flow.x) + Math.abs(first.y - flow.y)).toBeLessThan(3);
  await page.keyboard.press('Space');
  await expect(nodes(page)).toHaveCount(4);
  await near(page, { x: first.x + 20, y: first.y + 20 });
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('a finger that moves down in a palette that scrolls, scrolls it', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'no touch input');
    await open(page, name);
    await page.addStyleTag({ content: '.dnd-palette { height: 90px; }' });
    const palette = page.getByRole('complementary', { name: 'Palette' });
    const from = await center(item(page, 'Task'));
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    await touch('touchStart', from);
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', { x: from.x, y: from.y - step * 8 });
    await touch('touchEnd');
    await expect.poll(() => palette.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect(page.locator('wl-drag-preview')).toHaveCount(0);
    await expect(nodes(page)).toHaveCount(2);
  });

  test('a finger drags an item onto the canvas', async ({ page, browserName }) => {
    // Only Chromium can be given the touches of a finger that moves.
    test.skip(browserName !== 'chromium', 'no touch input');
    await open(page, name);
    const from = await center(item(page, 'Task'));
    const to = await free(page);
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    await touch('touchStart', from);
    for (let step = 1; step <= 10; step += 1) {
      await touch('touchMove', {
        x: from.x + ((to.x - from.x) * step) / 10,
        y: from.y + ((to.y - from.y) * step) / 10,
      });
    }
    await touch('touchEnd');
    await expect(nodes(page)).toHaveCount(3);
    await near(page, to);
  });
});
