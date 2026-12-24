import { center, drag, edges, expect, handle, node, nodes, open, pages, test } from './support';

pages('edges');

test('edges: templates draw, events are written', async ({ page }) => {
  await open(page, 'edges');
  await expect(page.locator('textPath')).toHaveText('text on the path');
  await expect(page.locator('textPath')).toHaveAttribute('href', '#path-e5-8');
  await nodes(page).filter({ hasText: 'Input 1' }).click();
  await expect(page.locator('output')).toHaveText('click node 1');
});

test('edge-renderer: the button in a label', async ({ page }) => {
  await open(page, 'edge-renderer');
  await page.getByLabel('Message for custom edge', { exact: true }).fill('hi');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('sent "hi"')).toBeVisible();
});

test('edge-toolbar: delete', async ({ page }) => {
  await open(page, 'edge-toolbar');
  await expect(edges(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Delete edge e1-3' }).click();
  await expect(edges(page)).toHaveCount(2);
});

test('floating-edges: follow a node, connection line', async ({ page }) => {
  await open(page, 'floating-edges');
  await expect(edges(page)).toHaveCount(8);
  const path = edges(page).nth(3).locator('path').first();
  const before = await path.getAttribute('d');
  await drag(page, await center(node(page, '3')), { x: 200, y: 200 });
  await expect(path).not.toHaveAttribute('d', before ?? '');
  await drag(page, await center(handle(node(page, '5'), 'bottom')), { x: 300, y: 300 }, { hold: true });
  await expect(page.locator('.angular-flow__connection path')).toHaveCount(1);
  await page.mouse.up();
});

test('custom-connection-line', async ({ page }) => {
  await open(page, 'custom-connection-line');
  const from = await center(handle(node(page, '1'), 'bottom'));
  await drag(page, from, { x: from.x + 60, y: from.y + 80 }, { hold: true });
  await expect(page.locator('.angular-flow__connection path.animated')).toHaveAttribute('d', /^M.* C /);
  await page.mouse.up();
  await drag(page, from, await center(handle(node(page, '2'), 'top')));
  await expect(edges(page)).toHaveCount(1);
});

test('easy-connect: body to body, and the grip moves', async ({ page }) => {
  await open(page, 'easy-connect');
  const [a, b] = [node(page, '1'), node(page, '2')];
  await drag(page, await center(a.locator('.body')), await center(b.locator('.body')), { hold: true });
  await expect(b).toContainText('Drop here');
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(1);
  const before = await center(a);
  const grip = await center(a.locator('.grip'));
  await drag(page, grip, { x: grip.x, y: grip.y - 60 });
  expect((await center(a)).y).toBeLessThan(before.y - 30);
});

test('undirectional: source to source, pane click, reconnect', async ({ page }) => {
  await open(page, 'undirectional');
  await drag(page, await center(handle(node(page, '10'), 'right')), await center(handle(node(page, '02'), 'top')));
  await expect(edges(page)).toHaveCount(13);
  await page.mouse.click(1200, 600);
  await expect(page.getByText('10 nodes, 13 edges')).toBeVisible();
});

test('snap-handle: snaps and connects', async ({ page }) => {
  await open(page, 'snap-handle');
  const [a, b] = [node(page, '1'), node(page, '2')];
  const to = await center(handle(b, 'top'));
  await drag(page, await center(handle(a, 'bottom')), { x: to.x - 100, y: to.y + 20 }, { hold: true });
  await page.mouse.move(to.x + 30, to.y - 10, { steps: 5 });
  await expect(b.locator('app-snap-node')).toHaveClass(/\bsnap\b/);
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(1);
});

test('validation: only B', async ({ page }) => {
  await open(page, 'validation');
  const from = await center(handle(node(page, '0'), 'right'));
  await drag(page, from, await center(handle(node(page, 'A'), 'top')), { hold: true });
  await expect(page.getByText('valid: false')).toBeVisible();
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(0);
  await drag(page, from, await center(handle(node(page, 'B'), 'top')), { hold: true });
  await expect(handle(node(page, 'B'), 'top')).toHaveClass(/\bvalid\b/);
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(1);
});

test('cancel-connection: canceled after five seconds', async ({ page }) => {
  await open(page, 'cancel-connection');
  await drag(page, await center(handle(node(page, '1'), 'bottom')), { x: 300, y: 500 }, { hold: true });
  // Any number: on a busy machine the first second is over before the assertion looks.
  await expect(page.getByText(/canceled in [1-5] seconds/)).toBeVisible();
  await expect(page.locator('.angular-flow__connection')).toHaveCount(1);
  await expect(page.locator('.angular-flow__connection')).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByText(/canceled in/)).toHaveCount(0);
  await page.mouse.up();
});

test('add-node-on-edge-drop', async ({ page }) => {
  await open(page, 'add-node-on-edge-drop');
  const from = await center(handle(node(page, '0'), 'bottom'));
  await drag(page, from, { x: from.x + 150, y: from.y + 150 });
  await expect(nodes(page)).toHaveCount(2);
  await expect(edges(page)).toHaveCount(1);
  expect((await center(nodes(page).filter({ hasText: 'Node 1' }))).x).toBeCloseTo(from.x + 150, -1);
});

test('reconnect-edge', async ({ page }) => {
  await open(page, 'reconnect-edge');
  const anchor = edges(page).filter({ hasText: 'both ends' }).locator('.angular-flow__edgeupdater-target');
  await drag(page, await center(anchor), await center(handle(node(page, '3'), 'top')));
  await expect(page.getByRole('list', { name: 'Events' })).toContainText('now from 5 to 3');
  await expect(page.getByRole('list', { name: 'Events' })).toContainText('the source stays');
});
