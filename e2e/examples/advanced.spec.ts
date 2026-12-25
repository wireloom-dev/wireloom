import { center, drag, expect, handle, node, open, pages, test } from './support';

// The accessibility scan of `stress`, with 625 nodes and their edges, takes half of the default timeout on an idle
// machine.
test.describe.configure({ timeout: 90_000 });

pages('advanced');

test('external-state-signal-store: a drag and the selection go through the store', async ({ page }) => {
  await open(page, 'external-state-signal-store');
  const from = await center(node(page, '2'));
  await drag(page, from, { x: from.x - 60, y: from.y + 30 });
  expect((await center(node(page, '2'))).x).toBeLessThan(from.x - 40);
  await expect(page.locator('.readout')).toHaveText('selected: 2');
});

test('external-state-service: a connection is added to the edges of the service', async ({ page }) => {
  await open(page, 'external-state-service');
  const from = await center(handle(node(page, '2'), 'bottom'));
  await drag(page, from, await center(handle(node(page, '4'), 'top')));
  await page.getByRole('button', { name: 'log' }).click();
  await expect(page.locator('.readout')).toHaveText('4 nodes, 4 edges');
});

test('layouting: the handles change sides with the direction', async ({ page }) => {
  await open(page, 'layouting');
  await expect(handle(node(page, '2'), 'bottom')).toBeVisible();
  await page.getByRole('button', { name: 'horizontal layout' }).click();
  await expect(handle(node(page, '2'), 'right')).toBeVisible();
  const source = await center(node(page, '2'));
  expect((await center(node(page, '2a'))).x).toBeGreaterThan(source.x);
});

test('stress: moving a node tells how long a frame took', async ({ page }) => {
  await open(page, 'stress');
  await page.getByRole('button', { name: 'move a node for 20 frames' }).click();
  // Twenty frames of 625 nodes: WebKit without a graphics card needs seconds. How fast it is, e2e/bench measures.
  await expect(page.locator('.readout')).toContainText('ms per frame', { timeout: 20_000 });
});

test('dev-tools: a drag is logged, and the inspector follows the node', async ({ page }) => {
  await open(page, 'dev-tools');
  await page.getByRole('button', { name: 'Node Inspector' }).click();
  await page.getByRole('button', { name: 'Change Logger' }).click();
  const info = page.locator('.info').filter({ hasText: 'id: 2a' });
  const before = await center(info);
  const from = await center(node(page, '2a'));
  await drag(page, from, { x: from.x + 80, y: from.y + 40 });
  await expect(page.getByRole('list', { name: 'Changes' })).toContainText('node 2a: position');
  expect((await center(info)).x).toBeGreaterThan(before.x + 60);
});

test('screenshot: the picture can be downloaded', async ({ page }) => {
  await open(page, 'screenshot');
  await page.getByRole('button', { name: 'Screenshot' }).click();
  const picture = page.getByRole('img', { name: 'Picture of the flow' });
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(300);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'download flow.svg' }).click();
  expect((await download).suggestedFilename()).toBe('flow.svg');
});
