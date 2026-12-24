import { expect, test, type Page } from '@playwright/test';
import { call, callAndHold, callForText, heldAnswer, listTools, stopHeldCall, toolNames, waitForTool } from './agent';
import { listen } from './console';
import { examples, fixture } from './playwright.config';

async function openEditor(page: Page): Promise<void> {
  await page.goto(`${fixture}/editor`);
  await waitForTool(page, 'graph_describe');
}
const graph = (page: Page) => page.locator('#graph');
const start = 'a@0,0 b@200,0 a>b';
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' }).click();
const refused = (code: string) => ({ ok: false, error: { code, message: expect.any(String) as unknown } });

test('an agent finds the tools of the diagram, with descriptions, schemas and hints', async ({ page }) => {
  const output = listen(page);
  await openEditor(page);
  const tools = await listTools(page);
  const names = tools.map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining(['graph_addEdges', 'graph_addNodes', 'graph_moveNodes']));
  for (const { description, title, inputSchema, origin } of tools) {
    expect(description.length).toBeGreaterThan(80);
    expect(title).not.toBe('');
    expect(inputSchema).toMatchObject({ type: 'object' });
    expect(origin).toBe(fixture);
  }
  const hints = Object.fromEntries(tools.map(({ name, annotations }) => [name, annotations]));
  expect(hints['graph_describe']).toEqual({
    readOnlyHint: true,
    consequentialHint: false,
    untrustedContentHint: true,
  });
  expect(hints['graph_addNodes']).toEqual({
    readOnlyHint: false,
    consequentialHint: false,
    untrustedContentHint: false,
  });
  expect(hints['graph_remove']).toEqual({
    readOnlyHint: false,
    consequentialHint: true,
    untrustedContentHint: false,
  });
  expect(output).toEqual([]);
});

test('an agent reads, adds, connects, moves and deletes, and each edit is one step for undo', async ({ page }) => {
  await openEditor(page);
  expect(await call(page, 'graph_describe')).toMatchObject({ ok: true });
  await expect(page.locator('#steps')).toHaveText('0');

  const edits: [tool: string, input: object, after: string][] = [
    ['graph_addNodes', { nodes: ['c', 'd'].map((id, x) => ({ id, position: { x, y: 200 }, data: {} })) }, ''],
    ['graph_addEdges', { edges: ['c', 'd'].map((target) => ({ source: 'a', target })) }, ''],
    ['graph_moveNodes', { nodes: ['a', 'b'].map((id, x) => ({ id, x, y: 50 })) }, ''],
    ['graph_remove', { nodes: ['a', 'c'] }, ''],
  ];
  const states = [
    start,
    'a@0,0 b@200,0 c@0,200 d@1,200 a>b',
    'a@0,0 b@200,0 c@0,200 d@1,200 a>b a>c a>d',
    'a@0,50 b@1,50 c@0,200 d@1,200 a>b a>c a>d',
    'b@1,50 d@1,200',
  ];
  await expect(graph(page)).toHaveText(start);
  for (const [index, [tool, input]] of edits.entries()) {
    const answer = call(page, tool, input);
    if (tool === 'graph_remove') await page.getByRole('button', { name: 'Yes' }).click();
    expect(await answer, tool).toMatchObject({ ok: true });
    await expect(graph(page)).toHaveText(states[index + 1] ?? '');
    await expect(page.locator('#steps')).toHaveText(String(index + 1));
  }
  for (const state of states.slice(0, -1).reverse()) {
    await undo(page);
    await expect(graph(page)).toHaveText(state);
  }
});

test('a refusal is a value with a code and a message', async ({ page }) => {
  const output = listen(page);
  await openEditor(page);
  const answer = await call(page, 'graph_addNodes', { nodes: 'c' });
  expect(answer).toMatchObject(refused('invalid-input'));
  expect(answer).toHaveProperty('error.issues.0.path');
  expect(await call(page, 'graph_moveNodes', { nodes: [{ id: 'nobody', x: 0, y: 0 }] })).toMatchObject(
    refused('rejected'),
  );
  await expect(graph(page)).toHaveText(start);
  expect(output).toEqual([]);
});

test('what an agent reads of a large diagram has at most 1,500 characters', async ({ page }) => {
  await openEditor(page);
  const nodes = Array.from({ length: 300 }, (_, index) => ({ data: { label: `Step ${String(index)}` } }));
  expect(await call(page, 'graph_addNodes', { nodes })).toMatchObject({ ok: true });
  for (const tool of ['graph_describe', 'graph_getNodes', 'graph_find']) {
    const text = await callForText(page, tool, {});
    expect(text.length, tool).toBeGreaterThan(200);
    expect(text.length, tool).toBeLessThanOrEqual(1500);
  }
});

test('a tool is there while its command can run, and a tool that ends itself still answers', async ({ page }) => {
  await openEditor(page);
  expect(await toolNames(page)).not.toContain('selection_clear');
  await call(page, 'selection_set', { nodes: ['a'] });
  await waitForTool(page, 'selection_clear');
  expect(await call(page, 'selection_clear')).toMatchObject({ ok: true });
  await waitForTool(page, 'selection_clear', false);
});

test.describe('the end of a flow', () => {
  test('unregisters its tools, and the next one registers them again', async ({ page }) => {
    const output = listen(page);
    await openEditor(page);
    const names = await toolNames(page);
    await page.getByRole('button', { name: 'Toggle' }).click();
    await expect.poll(() => toolNames(page)).toEqual([]);
    await page.getByRole('button', { name: 'Toggle' }).click();
    await expect.poll(() => toolNames(page)).toEqual(names);
    await page.getByRole('link', { name: 'Leave' }).click();
    await expect.poll(() => toolNames(page)).toEqual([]);
    expect(output).toEqual([]);
  });

  test('ends a call that waits, and a yes that comes too late changes nothing', async ({ page }) => {
    const output = listen(page);
    await openEditor(page);
    await callAndHold(page, 'graph_remove', { nodes: ['a'] });
    await expect(page.locator('#question')).toBeVisible();
    await page.getByRole('button', { name: 'Toggle' }).click();
    expect(JSON.parse((await heldAnswer(page)) ?? '')).toMatchObject(refused('unavailable'));
    await page.getByRole('button', { name: 'Yes' }).click();
    await expect(page.locator('#question')).toBeHidden();
    await expect(graph(page)).toHaveText(start);
    expect(output).toEqual([]);
  });
});

test('an agent that ends its call gets no answer, and a yes that comes too late changes nothing', async ({ page }) => {
  const output = listen(page);
  await openEditor(page);
  await callAndHold(page, 'graph_remove', { nodes: ['a'] });
  await expect(page.locator('#question')).toBeVisible();
  await stopHeldCall(page);
  expect(await heldAnswer(page)).toBe('AbortError');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.locator('#question')).toBeHidden();
  await expect(graph(page)).toHaveText(start);
  await expect(page.locator('#steps')).toHaveText('0');
  expect(output).toEqual([]);
});

test('the tools of a flow live next to a tool and a signal form that Angular registers', async ({ page }) => {
  await page.goto(`${fixture}/neighbours`);
  await waitForTool(page, 'graph_addNodes');
  await expect.poll(() => toolNames(page)).toEqual(['app_greet', 'graph_addNodes', 'ticket_submit']);
  // The page declared it first. The flow has a tool of the same name, and says that it was refused.
  expect(await callForText(page, 'app_greet', {})).toContain('from the application');
  await expect(page.getByRole('listitem')).toHaveText(
    /^webmcp-refused: .* flow "next-to-others": app_greet\. It says: ".*Duplicate tool name.*"\.$/,
  );
  expect(await call(page, 'graph_addNodes', { nodes: [{ id: 'new', data: {} }] })).toMatchObject({ ok: true });
  await expect(page.locator('.angular-flow__node')).toHaveCount(1);
  expect(JSON.parse(await callForText(page, 'ticket_submit', { title: 'Broken' }))).toEqual({ success: true });
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Broken');
});

test.describe('another origin', () => {
  // A page of another origin with the flow in a frame that may use tools: only `exposedTo` stands between them.
  const host = examples;
  const open = async (page: Page, address: string) => {
    await page.goto(`${host}/examples/basic`);
    await page.evaluate((src) => {
      const frame = document.createElement('iframe');
      Object.assign(frame, { src, allow: 'tools', id: 'flow' });
      document.body.append(frame);
    }, address);
    const frame = await (await page.waitForSelector('#flow')).contentFrame();
    if (!frame) throw new Error('no frame');
    await frame.waitForURL((url) => url.origin === fixture);
    await waitForTool(frame, 'graph_addNodes');
    return frame;
  };

  test('sees no tool of a flow, also when it asks for them', async ({ page }) => {
    await open(page, `${fixture}/editor`);
    expect(await toolNames(page, [fixture])).toEqual([]);
  });

  test('sees and calls the tools when the application names it, and only then', async ({ page }) => {
    const frame = await open(page, `${fixture}/exposed?to=${host}`);
    expect(await toolNames(page, [fixture])).toEqual(['graph_addNodes']);
    const answer = await callForText(page, 'graph_addNodes', { nodes: [{ data: {} }] }, [fixture]);
    expect(JSON.parse(answer)).toMatchObject({ ok: true });
    await expect(frame.locator('.angular-flow__node')).toHaveCount(1);
  });

  test('sees none that was opened to a third one', async ({ page }) => {
    await open(page, `${fixture}/exposed?to=https://agent.example`);
    expect(await toolNames(page, [fixture])).toEqual([]);
  });
});
