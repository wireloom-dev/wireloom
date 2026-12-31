// An editor with many plugins in a component with a shadow root. There the page tells of the focus, of the target of a
// key and of what is under the pointer only that it is somewhere in that component. The locators of Playwright find
// what is in an open shadow root by themselves.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { center, drag, edges, expect, node, nodes, open, selected, test } from './support';

const name = 'shadow-root-editor';
const menu = (page: Page) => page.getByRole('menu');
const entry = (page: Page, label: string) => page.getByRole('menuitem', { name: label });
const control = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const place = (page: Page, id: string) => node(page, id).evaluate((element) => element.style.transform);
/** WebKit reports a Mac on every system, so the flow listens to another key there than the browser itself. */
const mod = (page: Page) => page.evaluate(() => (navigator.userAgent.includes('Mac') ? 'Meta' : 'Control'));

test('the flow is in a shadow root, has its look, and no accessibility finding', async ({ page }) => {
  await open(page, name);
  expect(await page.evaluate(() => document.querySelector('wire-loom'))).toBeNull();
  await expect(node(page, 'plan')).toHaveCSS('border-top-width', '1px');
  const scan = await new AxeBuilder({ page })
    .include({ fromShadowDom: ['app-shadow-root-editor', 'wire-loom'] })
    // A button a page puts into a panel, as in support.ts.
    .exclude({ fromShadowDom: ['app-shadow-root-editor', 'wl-panel button'] })
    .analyze();
  expect(scan.violations).toEqual([]);
});

test('the context menu is worked with the keys, and gives the focus back', async ({ page }) => {
  await open(page, name);
  await node(page, 'plan').focus();
  await page.keyboard.press('Shift+F10');
  await expect(entry(page, 'Select all')).toBeFocused();
  const [at, box] = [await center(node(page, 'plan')), await menu(page).boundingBox()];
  expect(box?.x).toBeCloseTo(at.x, 0);
  expect(box?.y).toBeCloseTo(at.y, 0);
  await page.keyboard.press('ArrowDown');
  await expect(entry(page, 'Undo')).toBeFocused();
  await page.keyboard.press('s');
  await expect(entry(page, 'Select all')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(node(page, 'plan')).toBeFocused();

  await node(page, 'done').click({ button: 'right' });
  await expect(entry(page, 'Select all')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu(page)).toHaveCount(0);
  await expect(selected(page)).toHaveCount(3);
});

test('a drag snaps to a guide and is undone with a key', async ({ page }) => {
  await open(page, name);
  const before = await place(page, 'plan');
  const from = await center(node(page, 'plan'));
  const done = await center(node(page, 'done'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // The node follows from where the pointer is when the drag begins, which is after this step.
  await page.mouse.move(from.x - 5, from.y);
  // Two pixels beside the middle of the other node.
  await page.mouse.move(done.x - 5 + 2, from.y, { steps: 5 });
  await expect(page.locator('.wl-helper-lines path')).toHaveCount(1);
  await page.mouse.up();
  await expect.poll(async () => (await center(node(page, 'plan'))).x).toBeCloseTo(done.x, 0);
  await page.keyboard.press(`${await mod(page)}+z`);
  await expect.poll(() => place(page, 'plan')).toBe(before);
});

test('a node is duplicated and deleted with keys, and a new one is dropped or inserted', async ({ page }) => {
  await open(page, name);
  await node(page, 'plan').click();
  await page.keyboard.press(`${await mod(page)}+d`);
  await expect(nodes(page)).toHaveCount(4);
  await page.keyboard.press('Backspace');
  await expect(nodes(page)).toHaveCount(3);

  const source = control(page, 'New step');
  const target = await center(page.locator('.angular-flow__pane'));
  await drag(page, await center(source), target);
  await expect(nodes(page)).toHaveCount(4);
  const dropped = await nodes(page).last().boundingBox();
  expect(dropped?.x).toBeCloseTo(target.x, 0);
  await source.press('Enter');
  await expect(nodes(page)).toHaveCount(5);
});

test('a lasso selects what it is drawn around', async ({ page }) => {
  await open(page, name);
  const box = await node(page, 'plan').boundingBox();
  if (!box) throw new Error('not on the page');
  const [left, top, right, bottom] = [box.x - 20, box.y - 20, box.x + box.width + 20, box.y + box.height + 20];
  await page.mouse.move(left, top);
  await page.mouse.down();
  for (const [x, y] of [
    [right, top],
    [right, bottom],
    [left, bottom],
  ] as const) {
    await page.mouse.move(x, y, { steps: 5 });
  }
  await page.mouse.up();
  await expect(selected(page)).toHaveCount(1);
  await expect(selected(page)).toHaveAttribute('data-id', 'plan');
});

test('the focus stays on the points of an edge while they are deleted', async ({ page }) => {
  await open(page, name);
  await edges(page).focus();
  await page.keyboard.press('Enter');
  await control(page, 'Control point 2 of 2').focus();
  await page.keyboard.press('Delete');
  await expect(control(page, 'Control point 1 of 1')).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(control(page, 'Add control point 1')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(edges(page)).toBeFocused();
});

test('the text of a shape is written, and its keys are not those of the flow', async ({ page }) => {
  await open(page, name);
  await node(page, 'idea').dblclick();
  const field = node(page, 'idea').locator('textarea');
  await expect(field).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type('sx');
  await page.keyboard.press('Backspace');
  await field.blur();
  await expect(node(page, 'idea')).toHaveText('Ideas');
  await expect(nodes(page)).toHaveCount(3);
});
