import { center, drag, expect, node, nodes, open, pages, painted, test } from './support';

pages('spatial-index');

test('spatial-indexes: every index shows the same nodes, also after panning, and finds what is dragged', async ({
  page,
}) => {
  await open(page, 'spatial-indexes');
  const readout = page.locator('output');
  const shown = () => nodes(page).evaluateAll((all) => all.map((each) => (each as HTMLElement).dataset['id']));
  const seen: unknown[] = [];
  for (const index of ['default', 'packed R-tree', 'dynamic R-tree', 'hierarchical grid']) {
    await page.getByRole('button', { name: index, exact: true }).click();
    // The flow is made again: this node was out of view in the one before, and for a moment there are no nodes at all.
    await expect(node(page, 'r1.1.2')).toBeVisible();
    await expect
      .poll(async () => {
        const { length } = await shown();
        return length < 200 && (await readout.textContent()) === `${String(length)} of 447 nodes in view`;
      })
      .toBe(true);
    const before = await shown();

    await drag(page, await center(node(page, 'r1.1.1')), { x: 500, y: 400 });
    await expect(node(page, 'r1.1.1')).toHaveClass(/selected/);

    await page.mouse.move(600, 400);
    await page.mouse.wheel(7000, 0);
    await expect(node(page, 'r2')).toBeVisible();
    await expect(node(page, 'r1.1.2')).toHaveCount(0);
    await painted(page);
    const after = await shown();
    await expect(readout).toHaveText(`${String(after.length)} of 447 nodes in view`);
    seen.push({ before, after });
  }
  expect(new Set(seen.map((one) => JSON.stringify(one))).size).toBe(1);
});
