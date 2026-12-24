import { center, drag, edges, expect, handle, node, nodes, open, pages, selected, test, viewport } from './support';

pages('basics');

test('save-restore: positions and viewport come back', async ({ page }) => {
  await open(page, 'save-restore');
  const at = await center(node(page, '1'));
  await drag(page, { x: 900, y: 500 }, { x: 960, y: 530 });
  await drag(page, await center(node(page, '1')), { x: at.x + 200, y: at.y + 40 });
  await page.getByRole('button', { name: 'save' }).click();
  const saved = { view: await viewport(page), node: await node(page, '1').boundingBox() };

  await drag(page, { x: 900, y: 500 }, { x: 800, y: 420 });
  await drag(page, await center(node(page, '1')), { x: 500, y: 450 });
  expect(await viewport(page)).not.toBe(saved.view);
  await page.getByRole('button', { name: 'restore' }).click();
  await expect.poll(() => viewport(page)).toBe(saved.view);
  await expect.poll(() => node(page, '1').boundingBox()).toEqual(saved.node);
  await expect(edges(page)).toHaveCount(1);
});

test('provider: the sidebar follows a pan, a move and a selection', async ({ page }) => {
  await open(page, 'provider');
  const sidebar = page.getByRole('complementary', { name: 'State of the flow' });
  const transform = sidebar.locator('.transform');
  await expect(transform).toHaveText('[0.00, 0.00, 1.00]');
  const pane = await center(page.locator('.angular-flow__pane'));
  await drag(page, { x: pane.x, y: pane.y + 200 }, { x: pane.x + 50, y: pane.y + 230 });
  await expect(transform).toHaveText('[50.00, 30.00, 1.00]');

  await expect(sidebar.locator('li.chosen')).toHaveCount(0);
  const at = await center(node(page, '2'));
  await drag(page, at, { x: at.x + 40, y: at.y + 60 });
  await expect(sidebar.getByRole('listitem').nth(1)).toHaveText(/Node 2 - x: 1[34]\d\.00, y: 1[45]\d\.00/);
  await node(page, '3').click();
  await expect(sidebar.locator('li.chosen')).toHaveText(/^\s*Node 3 /);
});

test('controlled-viewport: each viewport keeps where it was panned to', async ({ page }) => {
  await open(page, 'controlled-viewport');
  const readout = page.locator('.readout');
  await drag(page, { x: 900, y: 500 }, { x: 960, y: 540 });
  await expect(readout).toHaveText(/viewport 1: 60, 40,\s+1\.00/);
  await page.getByRole('button', { name: 'toggle viewport' }).click();
  await expect(readout).toHaveText(/viewport 2: 100, 100,\s+1\.50/);
  await page.getByRole('button', { name: 'toggle viewport' }).click();
  await expect(readout).toHaveText(/viewport 1: 60, 40,\s+1\.00/);
});

test('multi-flows: a drag moves a node of one flow only', async ({ page }) => {
  await open(page, 'multi-flows');
  const [first, second] = [page.locator('wire-loom').first(), page.locator('wire-loom').last()];
  const there = await second.locator('.angular-flow__node').first().boundingBox();
  const moved = first.locator('.angular-flow__node').first();
  const at = await center(moved);
  await drag(page, at, { x: at.x, y: at.y + 60 });
  expect((await center(moved)).y).toBeGreaterThan(at.y + 40);
  expect(await second.locator('.angular-flow__node').first().boundingBox()).toEqual(there);
  await expect(selected(page)).toHaveCount(1);
});

test('default-nodes: a connection dragged between two handles is added', async ({ page }) => {
  await open(page, 'default-nodes');
  await expect(edges(page)).toHaveCount(2);
  await drag(page, await center(handle(node(page, '2'), 'bottom')), await center(handle(node(page, '4'), 'top')));
  await expect(edges(page)).toHaveCount(3);
  await expect(nodes(page)).toHaveCount(4);
});
