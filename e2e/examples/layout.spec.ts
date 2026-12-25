import { center, expect, handle, node, nodes, open, pages, test, viewport } from './support';

// ELK needs its time for 5,000 nodes, and the machine is shared with the other specs.
test.describe.configure({ timeout: 180_000 });

pages('layout');

test('auto-layout: every engine lays out the graph, in its worker too', async ({ page }) => {
  await open(page, 'auto-layout');
  for (const engine of ['dagre', 'tree', 'force', 'dagre in a worker', 'ELK in a worker']) {
    const button = page.getByRole('button', { name: engine, exact: true });
    await button.click();
    // Before the click is rendered, the readout is still the one of the engine before.
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('output')).toHaveText('done', { timeout: 30_000 });
    const boxes = await nodes(page).evaluateAll((all) =>
      all.map((each) => each.getBoundingClientRect().toJSON() as DOMRect),
    );
    for (const [index, one] of boxes.entries()) {
      for (const two of boxes.slice(index + 1)) {
        const apart = one.right <= two.left || two.right <= one.left || one.bottom <= two.top || two.bottom <= one.top;
        expect(apart, `${engine} keeps the nodes apart`).toBe(true);
      }
    }
  }
  await expect.poll(() => page.workers().length).toBe(2);
});

test('auto-layout: the nodes turn with the direction, and their handles', async ({ page }) => {
  await open(page, 'auto-layout');
  await page.getByRole('button', { name: 'turn to LR' }).click();
  await expect(page.locator('output')).toHaveText('done');
  await expect(handle(node(page, '2'), 'right')).toBeVisible();
  expect((await center(node(page, '2a'))).x).toBeGreaterThan((await center(node(page, '2'))).x);
});

test('auto-layout-groups: a group grows around a new node', async ({ page }) => {
  await open(page, 'auto-layout-groups');
  const width = () => node(page, 'one').evaluate((group: HTMLElement) => parseFloat(group.style.width));
  const before = await width();
  await page.getByRole('button', { name: 'add to the first group' }).click();
  await expect.poll(width).toBeGreaterThan(before);
});

test('auto-layout-large: 5,000 nodes are laid out in a worker while the page answers', async ({ page }, info) => {
  await open(page, 'auto-layout-large');
  await page.getByRole('button', { name: '5000 nodes' }).click();
  await page.getByRole('button', { name: 'lay out' }).click();
  await expect.poll(() => page.workers().length).toBe(1);
  // The page takes input while the worker computes.
  const before = await viewport(page);
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => viewport(page)).not.toBe(before);
  await expect(page.getByRole('button', { name: 'cancel' })).toBeEnabled();
  await expect(page.locator('output')).toHaveText(/computing: [\d.]+ ms, while moving: [\d.]+ ms/, {
    timeout: 150_000,
  });
  const readout = (await page.locator('output').textContent()) ?? '';
  info.annotations.push({ type: 'frames', description: readout });
  // ELK needs seconds for this graph. The limit only tells whether the page had to wait for it: other specs run on
  // the same machine, and the numbers of a quiet one are in the report of WP-404.
  expect(Number(/computing: ([\d.]+)/.exec(readout)?.[1])).toBeLessThan(1000);
});
