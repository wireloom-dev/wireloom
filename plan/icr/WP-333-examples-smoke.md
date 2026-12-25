# WP-333: a browser suite for the pages of the examples

Status: done
Requested by: agent-333 on 2026-12-24
Blocks: "a smoke test per example ... without hydration errors when served through the SSR fixture. The smoke tests run in CI with the examples job" (WP-333, US-333-05; the same sentence is in the briefs of the other example groups)

## Need

This work package owns `apps/examples/src/app/examples/edges/**` only. `e2e/declarative` belongs to WP-190,
`e2e` in `package.json` names its suites, and the SSR fixture has one page. There is no place here for a browser test of
an example, and no job called "examples".

## Smallest change that would work

1. `e2e/examples/playwright.config.ts` (with a `package.json` as `e2e/declarative` has), and `examples` in the `e2e`
   script of `package.json`. One spec per group, or one owner per spec file.
2. For "served through the SSR fixture": either the fixture gets the routes of the examples, or the sentence in the
   briefs is changed to what `edges/pages.spec.ts` does (`renderApplication` and hydration under jsdom).

The config and the spec below passed in Chromium against `dist/examples` on this branch (27 tests), and were then
removed.

```ts
import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4209)}`;

export default suite('examples', {
  fullyParallel: true,
  workers: 2,
  use: { baseURL: url },
  webServer: {
    command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4209)}`,
    url,
    reuseExistingServer: false,
  },
});
```

```ts
import { expect, test, type Locator, type Page } from '@playwright/test';

let output: string[] = [];
test.beforeEach(({ page }) => {
  output = [];
  page.on('console', (message) => {
    output.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => {
    output.push(error.message);
  });
});
test.afterEach(() => {
  expect(output).toEqual([]);
});

const node = (page: Page, text: string | RegExp) => page.locator('.angular-flow__node').filter({ hasText: text });
const edges = (page: Page) => page.locator('.angular-flow__edge');
const byId = (page: Page, id: string) => page.locator(`.angular-flow__node[data-id="${id}"]`);
const handle = (at: Locator, position: string) => at.locator(`.angular-flow__handle-${position}`).first();

async function open(page: Page, name: string): Promise<void> {
  await page.goto(`/examples/${name}`);
  await expect(page.locator('.angular-flow__node').first()).toBeVisible();
  await page.waitForTimeout(300);
}
async function center(at: Locator): Promise<{ x: number; y: number }> {
  const box = await at.boundingBox();
  if (!box) throw new Error('not on the page');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, up = true) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  if (up) await page.mouse.up();
}

const pages = [
  'edges',
  'edge-types',
  'edge-renderer',
  'edge-routing',
  'default-edge-overwrite',
  'edge-toolbar',
  'floating-edges',
  'custom-connection-line',
  'easy-connect',
  'undirectional',
  'snap-handle',
  'validation',
  'cancel-connection',
  'add-node-on-edge-drop',
  'reconnect-edge',
];
for (const name of pages) {
  test(`${name} renders`, async ({ page }) => {
    await open(page, name);
    await page.screenshot({ path: `../../test-results/shots/${name}.png` });
  });
}

test('edges: templates draw, events are written', async ({ page }) => {
  await open(page, 'edges');
  await expect(page.locator('textPath')).toHaveText('text on the path');
  await expect(page.locator('textPath')).toHaveAttribute('href', '#path-e5-8');
  await node(page, 'Input 1').click();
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
  await drag(page, await center(byId(page, '3')), { x: 200, y: 200 });
  await expect(path).not.toHaveAttribute('d', before ?? '');
  await drag(page, await center(handle(byId(page, '5'), 'bottom')), { x: 300, y: 300 }, false);
  await expect(page.locator('.angular-flow__connection path')).toHaveCount(1);
  await page.screenshot({ path: '../../test-results/shots/floating-line.png' });
  await page.mouse.up();
});

test('custom-connection-line', async ({ page }) => {
  await open(page, 'custom-connection-line');
  const from = await center(handle(byId(page, '1'), 'bottom'));
  await drag(page, from, { x: from.x + 60, y: from.y + 80 }, false);
  await expect(page.locator('.angular-flow__connection path.animated')).toHaveAttribute('d', /^M.* C /);
  await page.mouse.up();
  await drag(page, from, await center(handle(byId(page, '2'), 'top')));
  await expect(edges(page)).toHaveCount(1);
});

test('easy-connect: body to body, and the grip moves', async ({ page }) => {
  await open(page, 'easy-connect');
  const [a, b] = [byId(page, '1'), byId(page, '2')];
  await drag(page, await center(a.locator('.body')), await center(b.locator('.body')), false);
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
  await drag(page, await center(handle(byId(page, '10'), 'right')), await center(handle(byId(page, '02'), 'top')));
  await expect(edges(page)).toHaveCount(13);
  await page.mouse.click(1200, 600);
  await expect(page.getByText('10 nodes, 13 edges')).toBeVisible();
});

test('snap-handle: snaps and connects', async ({ page }) => {
  await open(page, 'snap-handle');
  const [a, b] = [byId(page, '1'), byId(page, '2')];
  const to = await center(handle(b, 'top'));
  await drag(page, await center(handle(a, 'bottom')), { x: to.x - 100, y: to.y + 20 }, false);
  await page.mouse.move(to.x + 30, to.y - 10, { steps: 5 });
  await expect(b.locator('app-snap-node')).toHaveClass(/\bsnap\b/);
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(1);
});

test('validation: only B', async ({ page }) => {
  await open(page, 'validation');
  const from = await center(handle(byId(page, '0'), 'right'));
  await drag(page, from, await center(handle(byId(page, 'A'), 'top')), false);
  await expect(page.getByText('valid: false')).toBeVisible();
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(0);
  await drag(page, from, await center(handle(byId(page, 'B'), 'top')), false);
  await expect(handle(byId(page, 'B'), 'top')).toHaveClass(/\bvalid\b/);
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(1);
});

test('cancel-connection: canceled after five seconds', async ({ page }) => {
  await open(page, 'cancel-connection');
  await drag(page, await center(handle(byId(page, '1'), 'bottom')), { x: 300, y: 500 }, false);
  await expect(page.getByText('canceled in 5 seconds')).toBeVisible();
  await expect(page.locator('.angular-flow__connection')).toHaveCount(1);
  await expect(page.locator('.angular-flow__connection')).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByText(/canceled in/)).toHaveCount(0);
  await page.mouse.up();
});

test('add-node-on-edge-drop', async ({ page }) => {
  await open(page, 'add-node-on-edge-drop');
  const from = await center(handle(byId(page, '0'), 'bottom'));
  await drag(page, from, { x: from.x + 150, y: from.y + 150 });
  await expect(page.locator('.angular-flow__node')).toHaveCount(2);
  await expect(edges(page)).toHaveCount(1);
  expect((await center(node(page, 'Node 1'))).x).toBeCloseTo(from.x + 150, -1);
});

test('reconnect-edge', async ({ page }) => {
  await open(page, 'reconnect-edge');
  const anchor = edges(page).filter({ hasText: 'both ends' }).locator('.angular-flow__edgeupdater-target');
  await drag(page, await center(anchor), await center(handle(byId(page, '3'), 'top')));
  await expect(page.getByRole('list', { name: 'Events' })).toContainText('now from 5 to 3');
  await expect(page.getByRole('list', { name: 'Events' })).toContainText('the source stays');
});
```

## Meanwhile

`apps/examples/src/app/examples/edges/pages.spec.ts` runs with `ng test examples`, so in `verify` and in CI: every page
renders, is rendered on the server and hydrates, and writes nothing to the console. It runs under jsdom, not in a
browser, and against a development build of the page.

## Outcome

Accepted 2026-12-24: one suite, `e2e/examples`, with a spec for each group of examples. It is set up on the branch `chore/examples-suite`; each group owns its own spec. Hydration behind a real server is for the fixture of WP-301.

Done, checked in the review of WP-310: see `e2e/examples/playwright.config.ts`.
