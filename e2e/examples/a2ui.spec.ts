import type { Locator, Page } from '@playwright/test';
import { center, drag, edges, expect, node, nodes, open, pages, painted, test } from './support';

pages('a2ui');

const boxOf = async (at: Locator) => {
  const box = await at.boundingBox();
  if (!box) throw new Error('not on the page');
  return box;
};

/** Whether no two nodes cover each other. */
async function isTidy(page: Page): Promise<boolean> {
  const boxes = await nodes(page).evaluateAll((all) =>
    all.map((each) => each.getBoundingClientRect().toJSON() as DOMRect),
  );
  return boxes.every((a, index) =>
    boxes
      .slice(index + 1)
      .every((b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top),
  );
}

test('an answer is a diagram you can ask back about, with the mouse and with the keyboard', async ({ page }) => {
  await open(page, 'a2ui-answer');
  await expect(nodes(page)).toHaveCount(5);
  await expect(edges(page)).toHaveCount(5);
  expect(await isTidy(page)).toBe(true);
  const [order, ship] = [await boxOf(node(page, 'order')), await boxOf(node(page, 'ship'))];
  expect(ship.y).toBeGreaterThan(order.y);
  const flow = await boxOf(page.locator('wire-loom'));
  expect(ship.y + ship.height).toBeLessThanOrEqual(flow.y + flow.height);

  const status = page.getByRole('status');
  await node(page, 'pack').click();
  await expect(status).toContainText('about four hours');
  await node(page, 'ship').focus();
  await page.keyboard.press('Enter');
  await expect(status).toContainText('The parcel leaves at five.');
  // The page scrolls with the wheel, and the diagram stays as large as it is.
  await page.mouse.move(order.x, order.y);
  const before = await boxOf(node(page, 'order'));
  await page.mouse.wheel(0, 40);
  await painted(page);
  expect((await boxOf(node(page, 'order'))).width).toBeCloseTo(before.width, 1);
});

test('a node holds a card of the basic catalog, and its button reaches the agent', async ({ page }) => {
  await open(page, 'a2ui-cards');
  const review = node(page, 'review');
  await expect(review).toContainText('Waits for you');
  await expect(node(page, 'publish')).toContainText('Not yet');
  // The layout has seen the cards at their size.
  await expect.poll(() => isTidy(page)).toBe(true);
  expect((await boxOf(review)).x).toBeGreaterThan((await boxOf(node(page, 'write'))).x);
  await review.getByRole('button', { name: 'Approve' }).click();
  await expect(review).toContainText('Approved');
  await expect(node(page, 'publish')).toContainText('Runs now');
});

test('a diagram grows while the agent writes, and the agent hears where a node is put', async ({ page }) => {
  await open(page, 'a2ui-stream');
  await page.getByRole('button', { name: 'Let the agent write' }).click();
  await expect(page.getByRole('status')).toHaveText('The diagram is ready.');
  await expect(nodes(page)).toHaveCount(5);
  await expect(edges(page)).toHaveCount(4);
  await expect(node(page, 'Report')).toHaveText('Report: done');
  expect(await isTidy(page)).toBe(true);

  const from = await center(node(page, 'Clean'));
  await drag(page, from, { x: from.x, y: from.y + 120 });
  await expect(page.getByRole('status')).toHaveText('The agent knows where you have put Clean.');
  // The first of the ten steps only passes the drag threshold, as in React Flow.
  expect((await center(node(page, 'Clean'))).y).toBeCloseTo(from.y + 108, 0);
});
