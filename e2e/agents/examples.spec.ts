// The example pages of the group `agents`, in a production build and with real WebMCP.
import { expect, test } from '@playwright/test';
import { call, callAndHold, heldAnswer, toolNames, waitForTool } from './agent';
import { listen } from './console';

let output: string[] = [];
test.beforeEach(({ page }) => {
  output = listen(page);
});
test.afterEach(() => {
  expect(output).toEqual([]);
});

test('agent-tools: the panel has the tools an agent of the browser finds, and runs one', async ({ page }) => {
  await page.goto('/examples/agent-tools');
  await waitForTool(page, 'graph_describe');
  const options = await page.getByRole('combobox', { name: 'Tool' }).getByRole('option').allTextContents();
  expect(options.map((name) => name.trim()).sort()).toEqual(await toolNames(page));
  await page.getByRole('combobox', { name: 'Tool' }).selectOption('graph_addNodes');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.locator('output')).toContainText('"added"');
  await expect(page.locator('.angular-flow__node')).toHaveCount(4);
});

test('agent-looks: an agent sets colours, icons and arrow heads, and cannot load an address', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/examples/agent-looks');
  const node = (label: string) => page.locator('.angular-flow__node').filter({ hasText: label });
  await expect(node('Pay')).toContainText('💳');

  await page.getByRole('button', { name: 'Payment has failed' }).click();
  await expect(node('Pay')).toHaveCSS('background-color', 'rgb(253, 232, 232)');
  // What the agent has not named stays.
  await expect(node('Pay')).toHaveCSS('border-top-left-radius', '8px');
  await expect(node('Pay')).toContainText('⚠️');
  const line = page.locator('.angular-flow__edge[data-id="pay-pack"] .angular-flow__edge-path');
  await expect(line).toHaveCSS('stroke', 'rgb(200, 30, 30)');
  await expect(line).toHaveAttribute('marker-end', /url/);

  await page.getByRole('button', { name: 'Add the delivery' }).click();
  await expect(node('Deliver')).toContainText('🚚');
  await expect(node('Deliver')).toHaveCSS('background-color', 'rgb(227, 246, 232)');

  await page.getByRole('button', { name: 'Use a picture' }).click();
  await expect(page.locator('output')).toContainText('must not use url()');
  expect(requests.filter((url) => url.includes('example.com'))).toEqual([]);
});

test('agent-canvas: an agent adds the background, the minimap and the controls, and takes them back', async ({
  page,
}) => {
  await page.goto('/examples/agent-canvas');
  const flow = page.locator('wire-loom');
  const parts = page.locator('wl-background, wl-minimap, wl-controls');
  await expect(page.locator('.angular-flow__node')).toHaveCount(3);
  await expect(parts).toHaveCount(0);

  await page.getByRole('button', { name: 'blueprint' }).click();
  await expect(flow).toHaveClass(/dark/);
  await expect(page.locator('wl-background')).toHaveCount(2);
  await expect(page.locator('wl-background').first()).toHaveCSS('background-color', 'rgb(11, 47, 91)');
  // In the dark a background has a colour of its own, which would hide the one below.
  await expect(page.locator('wl-background').last()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('.angular-flow__edge-path').first()).toHaveCSS('stroke', 'rgb(156, 201, 255)');

  await page.getByRole('button', { name: 'Add a minimap' }).click();
  await expect(page.locator('wl-minimap')).toBeVisible();
  await page.locator('.angular-flow__controls-zoomin').click();
  await expect(page.locator('.angular-flow__viewport')).toHaveCSS('transform', /matrix\(1\.2/);

  await page.getByRole('button', { name: 'Put it back' }).click();
  await expect(parts).toHaveCount(0);
  await expect(flow).not.toHaveClass(/dark/);
  await expect(page.locator('.angular-flow__node')).toHaveCount(3);
});

test('agent-full-access: an agent changes what draws the edges, a class and a rule, and sends no code', async ({
  page,
}) => {
  await page.goto('/examples/agent-full-access');
  const paths = page.locator('.angular-flow__edge-path');
  const canvas = page.locator('wire-loom canvas');
  const ask = (name: string) => page.getByRole('button', { name }).click();
  await expect(paths).toHaveCount(2);
  // The place for WebGL. The canvas that draws comes with the first edge on it.
  await expect(canvas).toHaveCount(1);

  for (const name of ['WebGL', 'on a canvas']) {
    await ask(name);
    await expect(page.locator('output')).toContainText('"ok":true');
    await expect(paths).toHaveCount(0);
    await expect(canvas).toHaveCount(2);
  }
  await ask('Back to SVG');
  await expect(paths).toHaveCount(2);

  await ask('Put a picture');
  const pay = page.locator('.angular-flow__node').filter({ hasText: 'Pay' });
  await expect(pay).toHaveClass(/is-pinned/);
  await expect(pay).toHaveCSS('background-image', /data:image/);
  await expect(pay).not.toHaveClass(/draggable/);

  await ask('Only allow connections');
  await expect(page.locator('output')).toContainText('"changed":["isValidConnection"]');
  const connect = async (from: string, to: string) => {
    const node = (id: string) => page.locator(`.angular-flow__node[data-id="${id}"]`);
    await node(from).locator('.source').dragTo(node(to).locator('.target'));
  };
  await connect('pack', 'order');
  await expect(paths).toHaveCount(2);
  await connect('order', 'pack');
  await expect(paths).toHaveCount(3);

  await ask('Run a script');
  await expect(page.locator('output')).toContainText('onclick');
  await expect(page.locator('[onclick]')).toHaveCount(0);
});

test('agent-code: the user sees the code of an agent, and it runs only after a yes', async ({ page }) => {
  await page.goto('/examples/agent-code');
  const output = page.locator('output');
  const dialog = page.getByRole('dialog');
  const order = page.locator('.angular-flow__node').filter({ hasText: 'Order' });
  const ask = async (name: string, answer: 'Allow' | 'Refuse') => {
    await page.getByRole('button', { name }).click();
    await dialog.getByRole('button', { name: answer }).click();
  };
  await page.getByRole('button', { name: 'circle' }).click();
  await expect(dialog.locator('pre')).toContainText('const nodes = flow.getNodes();');
  await dialog.getByRole('button', { name: 'Refuse' }).click();
  await expect(output).toContainText('rejected');
  await expect(order).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');

  await ask('circle', 'Allow');
  await expect(output).toContainText('3 nodes moved');
  await expect(order).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 150, 0)');
  await ask('no more connections', 'Allow');
  await expect(output).toContainText('"changed":["isValidConnection"]');
  await ask('mistake', 'Allow');
  await expect(output).toContainText('TypeError');
});

test('agent-assistant: a script builds the diagram tool by tool', async ({ page }) => {
  await page.goto('/examples/agent-assistant');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'worked' })).toHaveCount(5, { timeout: 10_000 });
  await expect(page.locator('.angular-flow__node')).toHaveCount(4);
  await expect(page.locator('.angular-flow__edge')).toHaveCount(3);
});

test('agent-confirm-delete: an agent of the browser waits for the user', async ({ page }) => {
  await page.goto('/examples/agent-confirm-delete');
  await waitForTool(page, 'graph_remove');
  const drafts = { nodes: ['draft-1', 'draft-2'] };
  await callAndHold(page, 'graph_remove', drafts);
  await expect(page.getByRole('dialog')).toContainText('draft-1');
  await page.keyboard.press('Escape');
  expect(JSON.parse((await heldAnswer(page)) ?? '')).toMatchObject({ ok: false, error: { code: 'rejected' } });
  await expect(page.locator('.angular-flow__node')).toHaveCount(3);

  await callAndHold(page, 'graph_remove', drafts);
  await page.getByRole('dialog').getByRole('button', { name: 'Allow' }).click();
  expect(JSON.parse((await heldAnswer(page)) ?? '')).toMatchObject({ ok: true });
  await expect(page.locator('.angular-flow__node')).toHaveCount(1);
});

test('agent-two-flows: each flow has its own set of tools', async ({ page }) => {
  await page.goto('/examples/agent-two-flows');
  await waitForTool(page, 'done_graph_addNodes');
  expect(await toolNames(page)).toEqual([
    'done_graph_addNodes',
    'done_graph_describe',
    'plan_graph_addNodes',
    'plan_graph_describe',
  ]);
  expect(await call(page, 'done_graph_addNodes', { nodes: [{ data: { label: 'New' } }] })).toMatchObject({ ok: true });
  await expect(page.locator('app-board').nth(0).locator('.angular-flow__node')).toHaveCount(2);
  await expect(page.locator('app-board').nth(1).locator('.angular-flow__node')).toHaveCount(2);
});

test('only a page that uses the adapter loads it, and no page loads the testing entry point', async ({ page }) => {
  const scripts = new Map<string, string>();
  page.on('response', (response) => {
    if (!response.url().endsWith('.js')) return;
    void response.text().then((text) => scripts.set(response.url(), text));
  });
  const loaded = () => [...scripts.values()].join('\n');
  await page.goto('/examples/basic', { waitUntil: 'networkidle' });
  expect(loaded()).toContain('angular-flow__');
  expect(loaded()).not.toContain('toolManager');
  await page.goto('/examples/agent-tools', { waitUntil: 'networkidle' });
  await expect.poll(loaded).toContain('toolManager');
  // A text of the controller for tests.
  expect(loaded()).not.toContain('is registered. There are');
});
