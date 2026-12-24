import type { Page } from '@playwright/test';
import { center, drag, expect, node, open, painted, pages, test } from './support';

pages('helper-lines');

const name = 'helper-lines';
const guides = (page: Page) => page.locator('.angular-flow__viewport .wl-helper-lines path');

/** The sides of a node on the screen, in whole pixels. */
async function sides(page: Page, id: string) {
  const box = await node(page, id).boundingBox();
  if (!box) throw new Error('not on the page');
  const { x, y, width, height } = box;
  const [left, right, top, bottom] = [x, x + width, y, y + height].map(Math.round);
  return { left, right, top, bottom };
}

/** Holds a node a few pixels beside the left side of the title: it follows from where the drag has begun. */
async function holdText(page: Page) {
  const from = await center(node(page, 'text'));
  const [text, title] = [await sides(page, 'text'), await sides(page, 'title')];
  const to = { x: from.x + (title.left ?? 0) - (text.left ?? 0), y: from.y + 60 };
  await drag(page, from, to, { hold: true });
  await painted(page);
  return { to, title };
}

test('helper-lines: a dragged node snaps to another one, with a guide until it is released', async ({ page }) => {
  await open(page, name);
  await expect(guides(page)).toHaveCount(0);
  const { title } = await holdText(page);
  await expect(guides(page)).toHaveCount(1);
  await expect.poll(async () => (await sides(page, 'text')).left).toBe(title.left);
  // Firefox counts the ends of the stroke to the box, so the middle of the line is what is compared.
  const line = await center(guides(page));
  expect(Math.abs(line.x - (title.left ?? 0))).toBeLessThanOrEqual(1);
  await page.mouse.up();
  await expect(guides(page)).toHaveCount(0);
  expect((await sides(page, 'text')).left).toBe(title.left);
});

test('helper-lines: Alt lets go of the line, and so does the switch of the page', async ({ page }) => {
  await open(page, name);
  const { to, title } = await holdText(page);
  await page.keyboard.down('Alt');
  await expect(guides(page)).toHaveCount(0);
  await page.mouse.move(to.x + 1, to.y);
  await expect.poll(async () => (await sides(page, 'text')).left).toBeGreaterThan((title.left ?? 0) + 2);
  await page.keyboard.up('Alt');
  await page.mouse.move(to.x, to.y);
  await expect.poll(async () => (await sides(page, 'text')).left).toBe(title.left);
  await page.mouse.up();

  await page.getByLabel('helper lines').uncheck();
  const from = await center(node(page, 'text'));
  await drag(page, from, { x: from.x + 4, y: from.y }, { hold: true });
  await expect.poll(async () => (await sides(page, 'text')).left).toBeGreaterThan(title.left ?? 0);
  await expect(guides(page)).toHaveCount(0);
  await page.mouse.up();
});

test('helper-lines: a node that has to stay in its parent stays there', async ({ page }) => {
  await open(page, name);
  const area = await sides(page, 'area');
  const from = await center(node(page, 'inside'));
  await drag(page, from, { x: from.x + 300, y: from.y }, { hold: true });
  await expect.poll(async () => (await sides(page, 'inside')).right).toBe(area.right);
  await expect(guides(page)).toHaveCount(1);
  await page.mouse.up();
  await expect(guides(page)).toHaveCount(0);
});

test('helper-lines: a resized side snaps, and the node keeps that size', async ({ page }) => {
  await open(page, name);
  await node(page, 'image').click();
  const before = await sides(page, 'image');
  const area = await sides(page, 'area');
  const from = await center(node(page, 'image').locator('.angular-flow__resize-control.line.right'));
  await drag(page, from, { x: from.x + (area.left ?? 0) - (before.right ?? 0) - 5, y: from.y }, { hold: true });
  await expect(guides(page)).toHaveCount(1);
  const expected = { ...before, right: area.left };
  await expect.poll(() => sides(page, 'image')).toEqual(expected);
  await page.mouse.up();
  await expect(guides(page)).toHaveCount(0);
  expect(await sides(page, 'image')).toEqual(expected);
});
