import { center, drag, edges, expect, handle, node, open, pages, test } from './support';

pages('composition');

test('use-connection: the panel follows the connection that is being made', async ({ page }) => {
  await open(page, 'use-connection');
  const panel = page.locator('.readout');
  const from = await center(handle(node(page, '2'), 'bottom'));
  await drag(page, from, await center(handle(node(page, '3'), 'top')), { hold: true });
  await expect(panel).toContainText('from 2 (source)');
  await expect(panel).toContainText('over node 3, valid');
  await page.mouse.up();
  await expect(panel).toHaveText('no connection');
  await expect(edges(page)).toHaveCount(3);
});

test('use-key-press: the keys and the combination are told while they are held', async ({ page }) => {
  await page.goto('/examples/use-key-press');
  const keys = page.locator('.composition output');
  await expect(keys).toHaveText(['released', 'released', 'released']);
  // Once more if the page was not listening yet.
  await expect(async () => {
    await page.keyboard.up('Shift');
    await page.keyboard.down('Shift');
    await expect(keys.nth(1)).toHaveText('pressed', { timeout: 500 });
  }).toPass();
  await page.keyboard.down('a');
  await expect(keys).toHaveText(['released', 'pressed', 'pressed']);
  await page.keyboard.up('a');
  await page.keyboard.up('Shift');
  await expect(keys).toHaveText(['released', 'released', 'released']);
});

test('use-node-connections: a handle tells when a connection comes and goes', async ({ page }) => {
  await open(page, 'use-node-connections');
  const from = await center(handle(node(page, '2'), 'right'));
  await drag(page, from, await center(handle(node(page, '5'), 'left')));
  await expect(page.locator('.readout')).toContainText('connected: 2 to 5');
  await expect(node(page, '2').locator('.count').last()).toHaveText('1');
  await page.locator('.angular-flow__edge').last().click();
  await page.keyboard.press('Backspace');
  await expect(page.locator('.readout')).toContainText('disconnected: 2 to 5');
});

test('use-update-node-internals: a handle added later can be connected from', async ({ page }) => {
  await open(page, 'use-update-node-internals');
  await page.getByRole('button', { name: 'add handle' }).click();
  await page.mouse.click(1000, 500);
  const added = node(page, 'added-1');
  await expect(added).toBeVisible();
  await drag(
    page,
    await center(node(page, '1').locator('[data-handleid="handle-1"]')),
    await center(handle(added, 'left')),
  );
  await expect(edges(page)).toHaveCount(1);
});

test('middlewares: a drag stops at the range of a ticked box', async ({ page }) => {
  await open(page, 'middlewares');
  await page.getByLabel('Restrict X').check();
  const from = await center(node(page, '2'));
  await drag(page, from, { x: 20, y: from.y });
  await expect(node(page, '2')).toHaveAttribute('style', /translate\(0px, /);
});

test('host-directives: the grip drags its node, and the button does not', async ({ page }) => {
  await open(page, 'host-directives');
  const composed = node(page, '1');
  const button = composed.getByRole('button');
  const at = await center(button);
  await drag(page, at, { x: at.x + 60, y: at.y + 40 });
  expect(await center(button)).toEqual(at);
  const grip = await center(composed.locator('app-grip'));
  await drag(page, grip, { x: grip.x + 80, y: grip.y + 40 });
  expect((await center(button)).x).toBeGreaterThan(at.x + 60);
});

test('host-directives: a click on a button in a node counts and selects', async ({ page }) => {
  await open(page, 'host-directives');
  for (const [id, text] of [
    ['1', 'count 1'],
    ['2', 'clicks 1'],
  ] as const) {
    await node(page, id).getByRole('button').click();
    await expect(node(page, id).getByRole('button')).toHaveText(text);
    await expect(node(page, id)).toHaveClass(/selected/);
  }
});

test('flow-plugin: a drag is taken back and done again with the keys', async ({ page }) => {
  await open(page, 'flow-plugin');
  const style = (): Promise<string | null> => node(page, '2').getAttribute('style');
  const start = await style();
  const from = await center(node(page, '2'));
  await drag(page, from, { x: from.x + 100, y: from.y + 60 });
  const moved = await style();
  expect(moved).not.toBe(start);
  await page.keyboard.press('Control+z');
  await expect.poll(style).toContain(start?.split(';')[0]);
  await page.keyboard.press('Control+y');
  await expect.poll(style).toContain(moved?.split(';')[0]);
});
