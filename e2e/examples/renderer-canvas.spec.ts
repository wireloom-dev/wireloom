import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { center, drag, edges, expect, node, nodes, open, pages, painted, test, viewport } from './support';

pages('renderer-canvas');

const readout = (page: Page) => page.locator('output');
const focused = (page: Page) => page.locator(':focus');
const canvas = (page: Page) => page.locator('canvas');
const picture = (page: Page) => canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());

/** The middle between the two nodes of an edge. Every built-in type goes through it. */
async function middle(page: Page, edge: number) {
  const from = await center(node(page, `from ${String(edge)}`));
  const to = await center(node(page, `to ${String(edge)}`));
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
}

test('canvas-edges: a click selects an edge on the canvas, and one in SVG', async ({ page }) => {
  await open(page, 'canvas-edges');
  await expect(edges(page)).toHaveCount(1);
  for (const edge of [1, 2, 4, 5]) {
    const { x, y } = await middle(page, edge);
    await page.mouse.click(x, y);
    await expect(readout(page)).toHaveText(`selected: ${String(edge)}`);
  }
  const { x, y } = await middle(page, 1);
  await page.mouse.click(x + 60, y + 30);
  await expect(readout(page)).toHaveText('selected: none');
});

test('canvas-edges: the keyboard goes through the edges, and a screen reader hears each one', async ({ page }) => {
  await open(page, 'canvas-edges');
  await page.locator('[role="group"]', { hasText: '4 edges' }).focus();
  await expect(focused(page)).toHaveAttribute('aria-label', '4 edges');
  await page.keyboard.press('ArrowRight');
  await expect(focused(page)).toHaveAttribute('aria-label', 'Edge from from 1 to to 1');
  await expect(focused(page)).toHaveAttribute('aria-roledescription', 'edge');
  await page.keyboard.press('ArrowDown');
  await expect(focused(page)).toHaveAttribute('aria-label', 'Edge from from 2 to to 2');
  const { violations } = await new AxeBuilder({ page }).include('wire-loom').disableRules('color-contrast').analyze();
  expect(violations.map(({ id, nodes: found }) => [id, ...found.map(({ html }) => html)])).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(readout(page)).toHaveText('selected: 2');
  await page.keyboard.press('Escape');
  await expect(readout(page)).toHaveText('selected: none');
  await expect(focused(page)).toHaveAttribute('aria-label', '4 edges');
});

test('canvas-edges: another colour scheme is drawn at once', async ({ page }) => {
  // The dashes of the animated edge stand still, so only the colours change.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'canvas-edges');
  const before = await picture(page);
  await painted(page);
  expect(await picture(page)).toBe(before);
  await page.getByRole('button', { name: 'light or dark' }).click();
  await expect.poll(() => picture(page)).not.toBe(before);
  await page.getByRole('button', { name: 'light or dark' }).click();
  await expect.poll(() => picture(page)).toBe(before);
});

test('canvas-edges: the end of an edge moves to another node', async ({ page }) => {
  await open(page, 'canvas-edges');
  const at = await center(node(page, 'to 1').locator('.angular-flow__handle-top'));
  const to = await center(node(page, 'to 2').locator('.angular-flow__handle-top'));
  // The area for it is beside the handle.
  await page.mouse.move(at.x, at.y - 12);
  await drag(page, { x: at.x, y: at.y - 12 }, to);
  await page.mouse.move((await middle(page, 1)).x, 5);
  await page.locator('[role="group"]', { hasText: '4 edges' }).focus();
  // An edge that was moved is the last one.
  await page.keyboard.press('End');
  await expect(focused(page)).toHaveAttribute('aria-label', 'Edge from from 1 to to 2');
});

test('canvas-level-of-detail: small nodes are pictures, and have their elements back when they are large enough', async ({
  page,
}) => {
  await open(page, 'canvas-level-of-detail');
  await expect(nodes(page)).toHaveCount(240);
  await page.getByRole('button', { name: 'see all' }).click();
  await expect(nodes(page)).toHaveCount(0);
  await painted(page);
  const small = await picture(page);
  // The flow still answers: a drag on what looks like a node moves the viewport.
  const before = await viewport(page);
  await drag(page, { x: 600, y: 400 }, { x: 640, y: 420 });
  await expect.poll(() => viewport(page)).not.toBe(before);
  expect(await picture(page)).not.toBe(small);
  await page.getByRole('button', { name: 'come close' }).click();
  // The ones in view come first, and then all others.
  await expect(node(page, '0')).toBeVisible();
  await expect(nodes(page)).toHaveCount(240);
});

test('canvas-level-of-detail: a node that is worked on keeps its element', async ({ page }) => {
  await open(page, 'canvas-level-of-detail');
  const move = async (): Promise<{ x: number; y: number }> => {
    const from = await center(node(page, '21'));
    await drag(page, from, { x: from.x + 60, y: from.y + 40 });
    const to = await center(node(page, '21'));
    return { x: to.x - from.x, y: to.y - from.y };
  };
  const near = await move();
  expect(near.x).toBeGreaterThan(40);
  await expect(node(page, '21')).toHaveClass(/selected/);
  await page.getByRole('button', { name: 'see all' }).click();
  await expect(nodes(page)).toHaveCount(1);
  // The same drag moves it as far on the screen as with all elements in the page.
  const far = await move();
  expect(Math.abs(far.x - near.x)).toBeLessThan(1);
  expect(Math.abs(far.y - near.y)).toBeLessThan(1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'come close' }).click();
  await expect(nodes(page)).toHaveCount(240);
});
