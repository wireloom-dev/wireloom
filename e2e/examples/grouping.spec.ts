import type { Page } from '@playwright/test';
import { center, drag, edges, expect, node, nodes, open, pages, selected, test } from './support';

pages('grouping');

const name = 'grouping-expand-collapse';
const button = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const ids = (page: Page) => nodes(page).evaluateAll((all) => all.map((each) => each.getAttribute('data-id')).sort());

/** Everything that is drawn: where each node is and how large, and the line of each edge. */
const picture = async (page: Page) => ({
  nodes: await nodes(page).evaluateAll((all) =>
    all
      .map((each) => {
        const { x, y, width, height } = each.getBoundingClientRect();
        return [each.getAttribute('data-id'), ...[x, y, width, height].map((value) => Math.round(value * 10) / 10)];
      })
      .sort(),
  ),
  edges: await edges(page).evaluateAll((all) =>
    all.map((each) => [each.getAttribute('data-id'), each.querySelector('path')?.getAttribute('d')]).sort(),
  ),
});

/** The point of a node where no button is. */
const grip = async (page: Page, id: string) => {
  const box = await node(page, id).boundingBox();
  if (!box) throw new Error('not on the page');
  return { x: box.x + 8, y: box.y + box.height - 6 };
};

test('a closed group hides its nodes, holds their edges, and opens to the same picture', async ({ page }) => {
  await open(page, name);
  const before = await picture(page);
  const fold = button(page, 'Payment');
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => ids(page)).toEqual(['note', 'order', 'payment', 'rate', 'ship', 'track']);
  await expect(edges(page)).toHaveCount(4);
  // The line from inside starts at the right border of the closed group.
  await expect
    .poll(async () => {
      const line = await page.locator('.angular-flow__edge[data-id="charge-ship"] path').first().boundingBox();
      const area = await node(page, 'payment').boundingBox();
      return Math.abs((line?.x ?? 0) - ((area?.x ?? 0) + (area?.width ?? 0)));
    })
    .toBeLessThan(8);

  await fold.click();
  await expect.poll(() => picture(page)).toEqual(before);
});

test('what follows a step can be hidden, saved, loaded and shown again', async ({ page }) => {
  await open(page, name);
  const before = await picture(page);
  const fold = button(page, 'What follows Check');
  await fold.click();
  await expect.poll(() => ids(page)).toEqual(['check', 'note', 'order', 'payment']);
  await button(page, 'save').click();
  await fold.click();
  await expect.poll(() => picture(page)).toEqual(before);
  await button(page, 'load').click();
  await expect.poll(() => ids(page)).toEqual(['check', 'note', 'order', 'payment']);
  await fold.click();
  await expect.poll(() => picture(page)).toEqual(before);
});

test('a node joins the group it is dropped on and goes with it, and one undo takes back the drag', async ({ page }) => {
  await open(page, name);
  const before = await picture(page);
  const from = await grip(page, 'note');
  const area = await center(node(page, 'payment'));
  await drag(page, from, { x: area.x - 60, y: area.y + 50 });
  /** From the corner of the group to the middle of the node. */
  const inside = async () => {
    const [group, own] = [await node(page, 'payment').boundingBox(), await center(node(page, 'note'))];
    return [Math.round(own.x - (group?.x ?? 0)), Math.round(own.y - (group?.y ?? 0))];
  };
  const place = await inside();
  const corner = await node(page, 'payment').boundingBox();
  if (!corner) throw new Error('not on the page');
  const border = { x: corner.x + corner.width / 2, y: corner.y + 6 };
  await drag(page, border, { x: border.x, y: border.y + 40 });
  await expect.poll(async () => (await node(page, 'payment').boundingBox())?.y).toBeGreaterThan(corner.y + 20);
  // The group takes the node along.
  await expect.poll(inside).toEqual(place);
  await button(page, 'undo').click();
  await button(page, 'undo').click();
  await expect.poll(() => picture(page)).toEqual(before);
});

test('the selected nodes become a group and are freed again without moving', async ({ page }) => {
  await open(page, name);
  const before = await picture(page);
  await expect(button(page, 'group')).toBeDisabled();
  const first = await grip(page, 'track');
  await page.mouse.click(first.x, first.y);
  // Control on a Mac opens the menu of the page, so the page is asked which key it listens to.
  const isMac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
  await page.keyboard.down(isMac ? 'Meta' : 'Control');
  const second = await grip(page, 'rate');
  await page.mouse.click(second.x, second.y);
  await page.keyboard.up(isMac ? 'Meta' : 'Control');
  await expect(selected(page)).toHaveCount(2);
  await button(page, 'group').click();
  await expect(nodes(page)).toHaveCount(before.nodes.length + 1);
  await expect(selected(page)).toHaveCount(1);
  const grouped = await picture(page);
  for (const place of before.nodes) expect(grouped.nodes).toContainEqual(place);
  await button(page, 'ungroup').click();
  await expect.poll(() => picture(page)).toEqual(before);
  await expect(selected(page)).toHaveCount(2);
});
