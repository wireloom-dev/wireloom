import { center, drag, edges, expect, node, nodes, open, pages, painted, selected, test, viewport } from './support';

pages('interaction');

test('interaction: nodes are dragged only when switched on', async ({ page }) => {
  await open(page, 'interaction');
  const at = await center(node(page, '2'));
  await drag(page, at, { x: at.x, y: at.y + 80 });
  // The drag has panned the view instead.
  expect((await center(node(page, '2'))).x).toBeCloseTo(at.x, 0);
  await page.getByLabel('nodesDraggable').check();
  const now = await center(node(page, '2'));
  await drag(page, now, { x: now.x, y: now.y + 80 });
  expect((await center(node(page, '2'))).y).toBeGreaterThan(now.y + 50);
  await expect(page.locator('output')).toContainText('drag stop of node 2');
});

test('click-distance: the threshold decides between click and pan', async ({ page }) => {
  await open(page, 'click-distance');
  const move = () => drag(page, { x: 100, y: 500 }, { x: 130, y: 500 });
  await move();
  await expect(page.locator('output')).toHaveText('pane clicks: 0');
  await page.getByRole('slider').fill('60');
  const before = await viewport(page);
  await move();
  await expect(page.locator('output')).toHaveText('pane clicks: 1');
  expect(await viewport(page)).toBe(before);
});

test('touch-device: two clicks connect', async ({ page }) => {
  await open(page, 'touch-device');
  await node(page, '1').locator('.angular-flow__handle.source').click();
  await expect(page.locator('.clickconnecting')).toHaveCount(1);
  await node(page, '2').locator('.angular-flow__handle.target').click();
  await expect(edges(page)).toHaveCount(1);
});

test('figma: a box selects, the name field has a name', async ({ page }) => {
  await open(page, 'figma');
  await drag(page, { x: 100, y: 100 }, { x: 1100, y: 650 });
  await expect(selected(page)).toHaveCount(4);
  await page.getByLabel('Name').fill('x');
});

test('drag-n-drop: drop and press', async ({ page }) => {
  await open(page, 'drag-n-drop');
  const canvas = page.locator('wire-loom');
  const output = page.getByRole('button', { name: 'output node' });
  await expect(output).toBeInViewport({ ratio: 1 });
  await output.dragTo(canvas, { targetPosition: { x: 300, y: 400 } });
  await expect(nodes(page)).toHaveCount(2);
  const box = await canvas.boundingBox();
  const added = await center(nodes(page).nth(1));
  expect(Math.abs(added.x - ((box?.x ?? 0) + 300))).toBeLessThan(2);
  expect(Math.abs(added.y - ((box?.y ?? 0) + 400))).toBeLessThan(2);
  await page.getByRole('button', { name: 'default node' }).click();
  await expect(nodes(page)).toHaveCount(3);
});

test('intersection: highlights what is under', async ({ page }) => {
  await open(page, 'intersection');
  const from = await center(node(page, '3'));
  const to = await center(node(page, '2'));
  await drag(page, from, { x: to.x + 10, y: to.y }, { hold: true });
  await expect(node(page, '2')).toHaveClass(/\bhighlight\b/);
  await page.mouse.up();
});

test('confirm-delete: keep, delete, escape', async ({ page }) => {
  await open(page, 'confirm-delete');
  await node(page, '2').click();
  await page.keyboard.press('Backspace');
  const dialog = page.getByRole('dialog', { name: 'Delete 1 nodes and 1 edges?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep' }).click();
  await expect(nodes(page)).toHaveCount(4);
  await node(page, '2').click();
  await page.keyboard.press('Backspace');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(nodes(page)).toHaveCount(3);
  await expect(edges(page)).toHaveCount(1);
  await node(page, '4').click();
  await page.keyboard.press('Backspace');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(nodes(page)).toHaveCount(3);
});

test('a11y: the labels, and panning to the focus', async ({ page }) => {
  await open(page, 'a11y');
  await expect(page.getByRole('button', { name: 'Custom Zoom in' })).toBeVisible();
  await expect(page.getByText('Custom Aria Label')).toHaveCount(1);
  const before = await viewport(page);
  await node(page, '6').focus();
  await expect.poll(() => viewport(page)).not.toBe(before);
  await page.getByLabel('autoPanOnNodeFocus').uncheck();
  const kept = await viewport(page);
  await node(page, '2').focus();
  await expect(node(page, '2')).toBeFocused();
  await painted(page);
  expect(await viewport(page)).toBe(kept);
});

test('interactive-minimap: it pans and reports clicks', async ({ page }) => {
  await open(page, 'interactive-minimap');
  const before = await viewport(page);
  const at = await center(page.locator('.angular-flow__minimap svg'));
  await drag(page, at, { x: at.x + 30, y: at.y + 20 });
  await expect.poll(() => viewport(page)).not.toBe(before);
  await page.locator('.angular-flow__minimap-node').first().click();
  await expect(page.locator('output').nth(1)).toContainText('minimap node');
  await page.getByRole('button', { name: 'toObject' }).click();
  await expect(page.locator('output').first()).toContainText('12 nodes, 0 edges');
  await page.getByRole('button', { name: 'toggle classes' }).click();
  await expect(page.locator('.angular-flow__node.marked')).not.toHaveCount(0);
});

test('custom-mini-map-node: circles', async ({ page }) => {
  await open(page, 'custom-mini-map-node');
  const circles = page.locator('.angular-flow__minimap circle');
  await expect(circles).toHaveCount(2);
  await page.getByRole('button', { name: 'add node' }).click();
  await expect(circles).toHaveCount(3);
  await page.getByRole('button', { name: 'hide all nodes' }).click();
  await expect(nodes(page)).toHaveCount(0);
});

test('lasso: selects what it goes around; off, the pane pans', async ({ page }) => {
  await open(page, 'lasso');
  const [a, b] = [await center(node(page, '1')), await center(node(page, '2'))];
  const [left, top, right, bottom] = [a.x - 120, a.y - 60, b.x + 100, b.y + 40];
  const before = await viewport(page);
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(right, top, { steps: 5 });
  await page.mouse.move(right, bottom, { steps: 5 });
  await page.mouse.move(left, bottom, { steps: 5 });
  await expect(page.locator('.lasso polygon')).toHaveCount(1);
  await page.mouse.up();
  await expect(selected(page)).toHaveCount(2);
  await expect(page.locator('.lasso')).toHaveCount(0);
  expect(await viewport(page)).toBe(before);
  await page.getByRole('button', { name: 'Lasso' }).click();
  await drag(page, { x: 100, y: 600 }, { x: 160, y: 620 });
  expect(await viewport(page)).not.toBe(before);
});

test('keys-and-commands: the keys of the application', async ({ page }) => {
  await open(page, 'keys-and-commands');
  const run = page.getByRole('button', { name: 'Toggle done (D)' });
  await expect(run).toBeDisabled();
  // `Mod` follows the browser's own platform, which a test browser may not share with the machine.
  const mac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
  await page.keyboard.press(mac ? 'Meta+a' : 'Control+a');
  await expect(selected(page)).toHaveCount(3);
  await page.keyboard.press('d');
  await expect(page.locator('output')).toHaveText('3 of 3 done');
  await run.click();
  await expect(page.locator('output')).toHaveText('0 of 3 done');
  await page.locator('.angular-flow__pane').click({ position: { x: 20, y: 500 } });
  await node(page, 'plan').click();
  // Nothing is bound to Backspace now, so a browser may do its own thing with it: WebKit goes back a page.
  // Stopped on the window, after the flow has heard the key.
  await page.evaluate(() => {
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Backspace') event.preventDefault();
    });
  });
  await page.keyboard.press('Backspace');
  await expect(nodes(page)).toHaveCount(3);
  await page.keyboard.press('x');
  await expect(nodes(page)).toHaveCount(2);
});
