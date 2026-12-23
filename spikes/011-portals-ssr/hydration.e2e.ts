import { expect, test, type Page } from '@playwright/test';

/** Everything under the application root that a portal or a flow renders. */
const ELEMENTS = 'wl-flow, wl-flow *';

/** Loads the server HTML with the application script held back, then lets it run. */
async function load(page: Page, url: string) {
  const errors: string[] = [];
  const logs: string[] = [];
  page.on('console', (m) => (m.type() === 'error' ? errors : logs).push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(url, { waitUntil: 'commit' });
  await page.locator('wl-flow .legend').waitFor({ state: 'attached' });
  await page.evaluate((selector) => {
    const w = window as unknown as { snapshot: Element[]; records: MutationRecord[] };
    w.snapshot = [...document.querySelectorAll(selector)];
    w.records = [];
    new MutationObserver((batch) => w.records.push(...batch)).observe(document.querySelector('app-root')!, {
      childList: true,
      subtree: true,
    });
  }, ELEMENTS);
  return {
    errors,
    logs,
    async hydrate() {
      release();
      await page.locator('body[data-stable]').waitFor({ state: 'attached' });
    },
  };
}

/** How the live DOM differs from the server DOM, element by element. */
const diff = (page: Page) =>
  page.evaluate((selector) => {
    const w = window as unknown as { snapshot: Element[]; records: MutationRecord[] };
    const now = [...document.querySelectorAll(selector)];
    const elements = (nodes: NodeList) => [...nodes].filter((n) => n.nodeType === 1);
    return {
      before: w.snapshot.length,
      after: now.length,
      same: now.filter((el, i) => el === w.snapshot[i]).length,
      added: w.records.flatMap((r) => elements(r.addedNodes)).length,
      removed: w.records.flatMap((r) => elements(r.removedNodes)).length,
    };
  }, ELEMENTS);

/** Elements that were removed and added again since the snapshot: a move. */
const moved = (page: Page) =>
  page.evaluate(() => {
    const { records } = window as unknown as { records: MutationRecord[] };
    const removed = new Set(records.flatMap((r) => [...r.removedNodes]));
    return records.flatMap((r) => [...r.addedNodes]).filter((n) => n.nodeType === 1 && removed.has(n)).length;
  });

const untouched = async (page: Page) => {
  const d = await diff(page);
  expect(d).toEqual({ before: d.before, after: d.before, same: d.before, added: 0, removed: 0 });
  expect(d.before).toBeGreaterThan(20);
};

/** The layer of every portal element, as `layer:class owner`. */
const layout = (page: Page) =>
  page.evaluate(() =>
    ['viewport-back', 'edge-labels', 'viewport-front', 'root'].flatMap((layer) =>
      [...document.querySelectorAll<HTMLElement>(`wl-flow .${layer} > *`)].map((el) =>
        `${layer}:${el.className} ${el.dataset['owner'] ?? ''}`.trim(),
      ),
    ),
  );

const EXPECTED = [
  'viewport-back:watermark',
  'viewport-back:watermark-2',
  'edge-labels:edge-label e1',
  'edge-labels:edge-label e2',
  'edge-labels:node-label 1',
  'edge-labels:node-label 2',
  'viewport-front:legend',
  'root:toolbar 1',
  'root:toolbar 2',
];

test.describe('server HTML', () => {
  test.use({ javaScriptEnabled: false });

  for (const mode of ['full', 'defer', 'skip']) {
    test(`has every portal in its target layer (${mode})`, async ({ page }) => {
      await page.goto(`/?mode=${mode}`);
      expect(await layout(page)).toEqual(EXPECTED);
      await expect(page.locator('.root demo-node-badge').first()).toHaveText('badge 1 node 1');
      await expect(page.locator('.edge-labels demo-edge-badge').first()).toHaveText('badge e1');
      await expect(page.locator('.nodes .toolbar, .edges div')).toHaveCount(0);
    });
  }
});

test('full hydration keeps every element, then portals stay live', async ({ page }) => {
  const app = await load(page, '/?mode=full');
  await app.hydrate();
  await untouched(page);
  expect(await layout(page)).toEqual(EXPECTED);
  await page.getByRole('button', { name: '1 clicked 0' }).click();
  await expect(page.getByRole('button', { name: '1 clicked 1' })).toBeVisible();

  await page.getByRole('button', { name: 'add', exact: true }).click();
  await expect(page.locator('.root > .toolbar')).toHaveCount(3);
  await page.getByRole('button', { name: 'remove' }).click();
  await expect(page.locator('.root > .toolbar')).toHaveCount(2);
  await expect(page.locator('.edge-label')).toHaveCount(1);
  expect(await moved(page)).toBe(0);
  expect(app.errors).toEqual([]);
  console.log(app.logs.filter((l) => l.includes('hydrated')).join('\n'));
});

test('event replay: a click in portal content before hydration is delivered', async ({ page }) => {
  const app = await load(page, '/?mode=full');
  await page.getByRole('button', { name: '2 clicked 0' }).click();
  await app.hydrate();
  await expect(page.getByRole('button', { name: '2 clicked 1' })).toBeVisible();
  await untouched(page);
  expect(app.errors).toEqual([]);
});

test('incremental hydration: the flow hydrates on a click inside portal content', async ({ page }) => {
  const app = await load(page, '/?mode=defer');
  await app.hydrate();
  // The application is stable and the block still dehydrated: nothing was cleaned up.
  await untouched(page);
  await expect(page.locator('[ngb]')).not.toHaveCount(0);
  await page.getByRole('button', { name: '1 clicked 0' }).click();
  await expect(page.getByRole('button', { name: '1 clicked 1' })).toBeVisible();
  await expect(page.locator('[ngb]')).toHaveCount(0);
  await untouched(page);
  expect(app.errors).toEqual([]);
});

test('ngSkipHydration host: no error, one copy of each portal, elements are new', async ({ page }) => {
  const app = await load(page, '/?mode=skip');
  await app.hydrate();
  expect(await layout(page)).toEqual(EXPECTED);
  const d = await diff(page);
  // Angular discards the server DOM below the host, so identity cannot hold here.
  expect(d.same).toBe(0);
  expect(d.after).toBe(d.before);
  expect(app.errors).toEqual([]);
});

/** The `data-owner` of each tag element of the server HTML, as it reads now. */
const serverTags = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { snapshot: HTMLElement[] }).snapshot
      .filter((el) => el.className === 'tag')
      .map((el) => el.dataset['owner']),
  );

test('hazard: a different first-render order on the client hands elements to other portals, silently', async ({
  page,
}) => {
  const app = await load(page, '/?mode=client-extra');
  expect(await serverTags(page)).toEqual(['a', 'b']);
  await app.hydrate();
  // The elements of the server survive, but each now shows the content of the portal before it.
  expect(await serverTags(page)).toEqual(['x', 'a']);
  expect(app.errors).toEqual([]);
});

test('hazard: a hydrate trigger around one declaring view loses its content until it hydrates', async ({ page }) => {
  const app = await load(page, '/?mode=inner-defer');
  const owners = () =>
    page.locator('.root > .toolbar').evaluateAll((els) => els.map((el) => el.getAttribute('data-owner')));
  // All three are in the server HTML. Where `2` sits depends on the server: its first request loads the
  // block's dependencies and registers `2` in a later pass (last); later requests register it in place.
  const server = await owners();
  expect([...server].sort()).toEqual(['1', '2', '3']);
  await app.hydrate();
  expect(await owners()).toEqual(['1', '3']);
  // Views are matched by position: an entry that follows the missing one is rebuilt.
  const rebuilt = server.at(-1) === '2' ? 0 : 1;
  expect(await diff(page)).toMatchObject({ added: rebuilt, removed: 1 + rebuilt });
  await page.locator('[data-id="2"] .body').click();
  await expect(page.locator('.root > .toolbar[data-owner="2"]')).toHaveText('deferred 2');
  expect(app.errors).toEqual([]);
});

test('1000 edge labels', async ({ page, request }) => {
  await request.get('/?mode=many&n=10');
  let start = Date.now();
  const html = await (await request.get('/?mode=many&n=1000')).text();
  const server = Date.now() - start;
  const app = await load(page, '/?mode=many&n=1000');
  start = Date.now();
  await app.hydrate();
  const hydrate = Date.now() - start;
  await untouched(page);
  await expect(page.locator('.edge-label')).toHaveCount(1000);
  const updates = await page.evaluate(async () => {
    const time = async (selector: string, done: () => boolean) => {
      const from = performance.now();
      document.querySelector<HTMLButtonElement>(selector)!.click();
      while (!done()) await new Promise((r) => setTimeout(r));
      return Math.round(performance.now() - from);
    };
    return {
      add: await time('button.add', () => document.querySelectorAll('.root > .toolbar').length === 2),
      remove: await time('button.remove', () => document.querySelectorAll('.edge-label').length === 999),
    };
  });
  expect(app.errors).toEqual([]);
  console.log(
    '1k',
    JSON.stringify({ serverMs: server, htmlKb: Math.round(html.length / 1024), hydrateMs: hydrate, ...updates }),
  );
});
