import { expect, test } from '@playwright/test';
import { call, fromServer, open, ready, toolNames } from './page';

const TOOLS = ['graph_addEdges', 'graph_addNodes', 'graph_describe', 'graph_getNodes', 'graph_remove'];

test('the browser under test: entry point and shape', async ({ page, browser }) => {
  await open(page);
  const shape = await page.evaluate(() => ({
    documentModelContext: 'modelContext' in document,
    navigatorModelContext: 'modelContext' in navigator,
    toolManager: 'toolManager' in window,
  }));
  console.log(`browser ${browser.version()} ${JSON.stringify(shape)}`);
  expect(shape).toEqual({ documentModelContext: true, navigatorModelContext: false, toolManager: false });
});

for (const binding of ['direct', 'angular']) {
  const query = `?binding=${binding}`;

  test.describe(`${binding} binding`, () => {
    test('server renders, hydrates and registers with zero console output', async ({ page, request }) => {
      const html = await (await request.get(`/${query}`)).text();
      expect(html).toContain('data-node="a"');
      expect(html).toContain('Review');
      expect(html).toMatch(/data-testid="status"[^>]*>server</);
      const output = await open(page, query);
      await ready(page);
      await expect(page.getByTestId('status')).toHaveText('ready 5');
      expect(await fromServer(page, '[data-node="a"]')).toBe(true);
      expect(await toolNames(page)).toEqual(TOOLS);
      expect(output).toEqual([]);
    });

    test('adds two nodes and an edge through WebMCP', async ({ page }) => {
      const output = await open(page, query);
      await ready(page);
      const added = await call(page, 'graph_addNodes', {
        nodes: [
          { id: 'c', position: { x: 180, y: 20 }, data: { label: 'Build' } },
          { id: 'd', position: { x: 180, y: 120 }, data: { label: 'Ship' } },
        ],
      });
      expect(added).toEqual({ ok: true, result: { added: { nodes: ['c', 'd'] } } });
      expect(await call(page, 'graph_addEdges', { edges: [{ id: 'cd', source: 'c', target: 'd' }] })).toEqual({
        ok: true,
        result: { added: { edges: ['cd'] } },
      });
      await expect(page.locator('[data-node]')).toHaveCount(4);
      await expect(page.locator('[data-edge="cd"]')).toHaveCount(1);
      await expect(page.getByTestId('log')).toHaveText('2 agent graph_addEdges');
      expect(output).toEqual([]);
    });

    test('invalid input changes nothing and returns the issues', async ({ page }) => {
      await open(page, query);
      await ready(page);
      const result = await call(page, 'graph_addNodes', {
        nodes: [{ id: 'c', position: { x: 'left' }, colour: 'red' }],
      });
      expect(result).toEqual({
        ok: false,
        error: {
          code: 'invalid-input',
          message: 'The input does not match the schema.',
          issues: [
            { path: '/nodes/0/position/y', message: 'is required' },
            { path: '/nodes/0/position/x', message: 'must be a finite number' },
            { path: '/nodes/0/colour', message: 'unknown property' },
          ],
        },
      });
      await expect(page.locator('[data-node]')).toHaveCount(2);
      await expect(page.getByTestId('log')).toHaveText('0');
    });

    test('a consequential tool waits for the user', async ({ page }) => {
      await open(page, query);
      await ready(page);
      const declined = call(page, 'graph_remove', { nodes: ['b'] });
      await page.getByRole('button', { name: 'Cancel' }).click();
      expect(await declined).toMatchObject({ ok: false, error: { code: 'rejected' } });
      const allowed = call(page, 'graph_remove', { nodes: ['b'] });
      await page.getByRole('button', { name: 'Allow' }).click();
      expect(await allowed).toEqual({ ok: true, result: { removed: { nodes: ['b'], edges: ['ab'] } } });
      await expect(page.locator('[data-node]')).toHaveCount(1);
    });

    test('destroying the flow while a call waits refuses it and unregisters', async ({ page }) => {
      const output = await open(page, query);
      await ready(page);
      const pending = call(page, 'graph_remove', { nodes: ['b'] });
      await expect(page.getByTestId('confirm')).toBeVisible();
      await page.getByRole('button', { name: 'Destroy one' }).click();
      expect(await pending).toEqual({
        ok: false,
        error: { code: 'unavailable', message: 'The flow no longer exists.' },
      });
      await expect.poll(() => toolNames(page)).toEqual([]);
      expect(output).toEqual([]);
    });

    test('two flows: the second is refused per tool without a prefix, both work with one', async ({ page }) => {
      const output = await open(page, `${query}&flows=2`);
      await ready(page, 2);
      await expect(page.locator('[data-flow="one"] [data-testid="status"]')).toHaveText('ready 5');
      await expect(page.locator('[data-flow="two"] [data-testid="status"]')).toHaveText('ready 0');
      await expect(page.locator('[data-flow="two"] li')).toHaveCount(5);
      await expect(page.locator('[data-flow="two"] li').first()).toContainText('webmcp-registration-failed');
      // The first flow going away does not hand its names to the second.
      await page.getByRole('button', { name: 'Destroy one' }).click();
      await expect.poll(() => toolNames(page)).toEqual([]);
      expect(output).toEqual([]);

      await page.goto(`/${query}&flows=2&prefix`);
      await ready(page, 2);
      expect(await toolNames(page)).toEqual([...TOOLS.map((n) => `one_${n}`), ...TOOLS.map((n) => `two_${n}`)]);
      await call(page, 'two_graph_addNodes', { nodes: [{ position: { x: 1, y: 1 } }] });
      await expect(page.locator('[data-flow="one"] [data-node]')).toHaveCount(2);
      await expect(page.locator('[data-flow="two"] [data-node]')).toHaveCount(3);
    });

    test('an application tool of the same name: whoever registers second is refused', async ({ page }) => {
      const output = await open(page, `${query}&appTool=first`);
      await ready(page);
      await expect(page.getByTestId('app')).toHaveText('application tool registered');
      await expect(page.getByTestId('status')).toHaveText('ready 4');
      await expect(page.locator('li')).toContainText('graph_describe: Duplicate tool name');
      expect(output).toEqual([]);

      await page.goto(`/${query}`);
      await ready(page);
      await page.getByRole('button', { name: 'Register application tool' }).click();
      await expect(page.getByTestId('app')).toHaveText('application tool refused: Duplicate tool name');
    });
  });
}
