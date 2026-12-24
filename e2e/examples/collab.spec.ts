import type { Locator, Page } from '@playwright/test';
import { center, drag, expect, handle, open, pages, test } from './support';

pages('collab');

const name = 'collab-two-clients';

const nodeIn = (flow: Locator, id: string): Locator => flow.locator(`.angular-flow__node[data-id="${id}"]`);
const edgesIn = (flow: Locator): Locator => flow.locator('.angular-flow__edge');
/** Where a node is in its own flow. */
const place = async (flow: Locator, id: string) => {
  const [box, frame] = [await nodeIn(flow, id).boundingBox(), await flow.boundingBox()];
  if (!box || !frame) throw new Error('not on the page');
  return { x: Math.round(box.x - frame.x), y: Math.round(box.y - frame.y) };
};

async function both(page: Page) {
  await open(page, name);
  const flows = page.locator('app-shared-flow');
  await expect(flows).toHaveCount(2);
  return { ada: flows.nth(0), ben: flows.nth(1), connected: page.getByLabel('Connected') };
}

test('the others see a drag while it goes on, and the cursor with it', async ({ page }) => {
  const { ada, ben } = await both(page);
  const start = await place(ben, 'idea');
  const from = await center(nodeIn(ada, 'idea'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const seen: number[] = [];
  for (const x of [40, 80, 120]) {
    await page.mouse.move(from.x + x, from.y + 20, { steps: 4 });
    await expect.poll(() => place(ben, 'idea')).toEqual(await place(ada, 'idea'));
    seen.push((await place(ben, 'idea')).x - start.x);
  }
  expect(seen[0]).toBeGreaterThan(20);
  expect(seen[1]).toBeGreaterThan(seen[0] ?? 0);
  expect(seen[2]).toBeGreaterThan(seen[1] ?? 0);

  const cursor = ben.locator('.wl-collab-cursor');
  await expect(cursor).toHaveText('Ada');
  const shift = async () => {
    const [mark, frame, other] = [await cursor.boundingBox(), await ben.boundingBox(), await ada.boundingBox()];
    if (!mark || !frame || !other) return NaN;
    return Math.abs(mark.x - frame.x - (from.x + 120 - other.x));
  };
  await expect.poll(shift).toBeLessThan(2);
  await page.mouse.up();
  // What Ada has selected is framed for Ben, and not selected there.
  await expect(ben.locator('.wl-collab-selection')).toHaveCount(1);
  await expect(ben.locator('.angular-flow__node.selected')).toHaveCount(0);
  await expect(ada.locator('.wl-collab-selection')).toHaveCount(0);
});

test('two that were apart end the same: a drag, a connection and a deletion', async ({ page }) => {
  const { ada, ben, connected } = await both(page);
  await connected.uncheck();
  await expect(ada.getByText('Nobody else is here')).toBeVisible();

  const from = await center(nodeIn(ada, 'idea'));
  await drag(page, from, { x: from.x + 90, y: from.y - 10 });
  await drag(
    page,
    await center(handle(nodeIn(ada, 'plan'), 'bottom')),
    await center(handle(nodeIn(ada, 'work'), 'top')),
  );
  await expect(edgesIn(ada)).toHaveCount(2);
  await nodeIn(ben, 'work').click();
  await page.keyboard.press('Backspace');
  await expect(nodeIn(ben, 'work')).toHaveCount(0);
  await expect(nodeIn(ada, 'work')).toHaveCount(1);

  await connected.check();
  await expect(nodeIn(ada, 'work')).toHaveCount(0);
  for (const flow of [ada, ben]) {
    await expect(flow.locator('.angular-flow__node')).toHaveCount(2);
    // The new edge has lost its node.
    await expect(edgesIn(flow)).toHaveCount(1);
  }
  expect(await place(ben, 'idea')).toEqual(await place(ada, 'idea'));

  // Ben takes his deletion back, and with the node comes the edge that Ada has made.
  await ben.getByRole('button', { name: 'Undo' }).click();
  for (const flow of [ada, ben]) await expect(edgesIn(flow)).toHaveCount(2);
});

test('undo takes back my own last edit only', async ({ page }) => {
  const { ada, ben } = await both(page);
  const start = await place(ada, 'idea');
  const mine = await center(nodeIn(ada, 'idea'));
  await drag(page, mine, { x: mine.x + 60, y: mine.y });
  const theirs = await center(nodeIn(ben, 'plan'));
  await drag(page, theirs, { x: theirs.x + 30, y: theirs.y + 40 });
  const moved = await place(ben, 'plan');
  await expect.poll(() => place(ada, 'plan')).toEqual(moved);
  await ada.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => place(ben, 'idea')).toEqual(start);
  expect(await place(ada, 'plan')).toEqual(moved);
  await expect(ada.getByRole('button', { name: 'Undo' })).toBeDisabled();
});
