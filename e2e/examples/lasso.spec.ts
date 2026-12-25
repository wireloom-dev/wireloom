import type { Page } from '@playwright/test';
import { drag, expect, node, nodes, open, pages, painted, selected, test, viewport, type Point } from './support';

pages('lasso');

const name = 'lasso-selection';
const button = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const strokes = (page: Page) => page.locator('.angular-flow__node-freehand');
const ids = (page: Page) => selected(page).evaluateAll((all) => all.map((each) => (each as HTMLElement).dataset['id']));

async function box(page: Page, id: string) {
  const found = await node(page, id).boundingBox();
  if (!found) throw new Error('not on the page');
  return { left: found.x, top: found.y, right: found.x + found.width, bottom: found.y + found.height };
}

/** Draws along the points with the mouse, and lets go unless it shall be held. */
async function draw(page: Page, points: readonly Point[], { hold = false } = {}): Promise<void> {
  const [first, ...rest] = points;
  if (!first) return;
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const { x, y } of rest) await page.mouse.move(x, y, { steps: 5 });
  if (!hold) await page.mouse.up();
}

/** A shape around the first and the fourth node that leaves out the second, which the box around it holds. */
async function aroundOneAndFour(page: Page): Promise<Point[]> {
  const one = await box(page, '1');
  const four = await box(page, '4');
  return [
    { x: one.left - 10, y: one.top - 10 },
    { x: one.right + 8, y: one.top - 10 },
    { x: one.right + 8, y: four.top - 10 },
    { x: four.right + 10, y: four.top - 10 },
    { x: four.right + 10, y: four.bottom + 10 },
    { x: one.left - 10, y: four.bottom + 10 },
  ];
}

test('a lasso selects what it goes around, and Shift still draws the rectangle', async ({ page }) => {
  await open(page, name);
  const before = await viewport(page);
  await draw(page, await aroundOneAndFour(page), { hold: true });
  await expect(page.locator('.wl-lasso-line')).toBeVisible();
  await expect(page.locator('.angular-flow__selection')).toHaveCount(0);
  await page.mouse.up();
  await expect.poll(() => ids(page)).toEqual(['1', '4']);
  await expect(page.locator('.wl-lasso-line')).toHaveCount(0);
  expect(await viewport(page)).toBe(before);

  // A WebKit of any system says that it is a Mac, so the page is asked which key adds.
  const isMac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
  const multi = isMac ? 'Meta' : 'Control';
  const three = await box(page, '3');
  await page.keyboard.down(multi);
  await draw(page, [
    { x: three.left - 10, y: three.top - 10 },
    { x: three.right + 10, y: three.top - 10 },
    { x: three.right + 10, y: three.bottom + 10 },
    { x: three.left - 10, y: three.bottom + 10 },
  ]);
  await page.keyboard.up(multi);
  await expect.poll(() => ids(page)).toEqual(['1', '3', '4']);

  const two = await box(page, '2');
  await page.keyboard.down('Shift');
  await drag(page, { x: two.left - 10, y: two.top - 10 }, { x: two.right + 10, y: two.bottom + 10 }, { hold: true });
  await expect(page.locator('.angular-flow__selection')).toBeVisible();
  await expect(page.locator('.wl-lasso-line')).toHaveCount(0);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect.poll(() => ids(page)).toEqual(['2']);
});

test('a stroke is a node that is moved by its line, and undone', async ({ page }) => {
  await open(page, name);
  await button(page, 'pen').click();
  const one = await box(page, '1');
  // Around the first node, starting on the canvas.
  const ring = [
    { x: one.left - 15, y: one.top - 15 },
    { x: one.right + 15, y: one.top - 15 },
    { x: one.right + 15, y: one.bottom + 15 },
    { x: one.left - 15, y: one.bottom + 15 },
    { x: one.left - 15, y: one.top - 15 },
  ];
  await draw(page, ring);
  await expect(strokes(page)).toHaveCount(1);
  const drawn = await strokes(page).boundingBox();
  expect(drawn?.x).toBeCloseTo(one.left - 15, -1);
  expect(drawn?.width).toBeCloseTo(one.right - one.left + 30, -1);

  await button(page, 'move').click();
  // The stroke is around the node, and does not take its clicks.
  await page.mouse.click((one.left + one.right) / 2, (one.top + one.bottom) / 2);
  await expect.poll(() => ids(page)).toEqual(['1']);

  const place = () => strokes(page).evaluate((element) => (element as HTMLElement).style.transform);
  const start = await place();
  const onLine = { x: one.left + 20, y: one.top - 15 };
  await drag(page, onLine, { x: onLine.x, y: onLine.y - 40 });
  await expect.poll(place).not.toBe(start);
  await expect.poll(async () => (await box(page, '1')).top).toBe(one.top);

  await button(page, 'undo').click();
  await expect.poll(place).toBe(start);
  await button(page, 'undo').click();
  await expect(strokes(page)).toHaveCount(0);
});

test('a click draws nothing, and Escape gives a drawing up', async ({ page }) => {
  await open(page, name);
  await button(page, 'pen').click();
  const four = await box(page, '4');
  const from = { x: four.left - 40, y: four.bottom + 30 };
  await page.mouse.click(from.x, from.y);
  await expect(strokes(page)).toHaveCount(0);

  await draw(page, [from, { x: from.x + 100, y: from.y + 30 }], { hold: true });
  await expect(page.locator('.wl-freehand-preview')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.wl-freehand-preview')).toHaveCount(0);
  await page.mouse.up();
  await expect(strokes(page)).toHaveCount(0);
  await expect(nodes(page)).toHaveCount(4);
  await expect(button(page, 'undo')).toBeDisabled();
});

for (const { tool, line } of [
  { tool: 'lasso', line: '.wl-lasso-line' },
  { tool: 'pen', line: '.wl-freehand-preview' },
]) {
  test(`the release after Escape is no click on the pane with the ${tool}`, async ({ page }) => {
    await open(page, name);
    await button(page, 'move').click();
    const four = await box(page, '4');
    await page.mouse.click((four.left + four.right) / 2, (four.top + four.bottom) / 2);
    await expect.poll(() => ids(page)).toEqual(['4']);
    await button(page, tool).click();
    await expect.poll(() => ids(page)).toEqual(['4']);
    const from = { x: four.left - 40, y: four.bottom + 30 };
    await draw(page, [from, { x: from.x + 100, y: from.y + 30 }], { hold: true });
    await expect(page.locator(line)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator(line)).toHaveCount(0);
    await page.mouse.move(from.x + 110, from.y + 30);
    await page.mouse.up();
    await painted(page);
    expect(await ids(page)).toEqual(['4']);
  });
}
