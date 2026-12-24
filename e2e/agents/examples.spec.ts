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
