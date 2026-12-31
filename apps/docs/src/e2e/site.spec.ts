// Every page of the site: rendered before the browser, taken over without a word on the console.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { developmentUrl } from './playwright.config';

const root = new URL('../../../../', import.meta.url);
/** Every guide on the disk: `plugins/history.md` is the page `plugins-history`. */
const guides = readdirSync(new URL('docs/guides/', root), { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.md'))
  .map((file) => file.slice(0, -3).replaceAll(/[\\/]/g, '-'));
/** Every entry point that exports something: an extension that is not written yet has a golden and no page. */
const references = readdirSync(new URL('api/', root))
  .filter((file) => /^export /m.test(readFileSync(new URL(`api/${file}`, root), 'utf8')))
  .map((file) => file.replace('.api.md', ''));
/**
 * What the browser itself says: no agent is there to take the tools, how fast its driver read a picture, and that it has
 * no WebGL without a graphics card.
 */
const EXPECTED = /webmcp-unavailable|GL Driver Message \(OpenGL, Performance|Failed to create WebGL context: /;

const examples = (
  JSON.parse(readFileSync(new URL('apps/docs/src/gallery.json', root), 'utf8')) as { name: string }[]
).map(({ name }) => `/examples/${name}`);
const paths = ['/', '/examples', ...examples, '/404', ...guides.map((slug) => `/guides/${slug}`), ...references.map((id) => `/reference/${id}`)];

/** Everything the page says from now on. */
function listen(page: Page): string[] {
  const said: string[] = [];
  page.on('console', (message) => said.push(message.text()));
  page.on('pageerror', (error) => said.push(String(error)));
  return said;
}

for (const path of paths) {
  test(`${path} is prerendered and hydrates`, async ({ page, request }) => {
    const html = await (await request.get(path)).text();
    expect(html).toContain('<h1');

    const said = listen(page);
    await page.goto(path, { waitUntil: 'networkidle' });
    expect(said.filter((line) => !EXPECTED.test(line))).toEqual([]);

    // The development build reports what it took over, and any node it could not.
    await page.goto(`${developmentUrl}${path}`, { waitUntil: 'networkidle' });
    await expect.poll(() => said.filter((line) => line.startsWith('Angular hydrated'))).toHaveLength(1);
    // Lit says that it is in development mode, on the page of the A2UI plugin, whose renderer brings it.
    expect(said.filter((line) => !/^(Angular |Lit is in dev mode\.)/.test(line) && !EXPECTED.test(line))).toEqual([]);
    expect(said.join('\n')).toContain(' 0 component(s) were skipped');
  });
}

test('a live example answers after hydration', async ({ page }) => {
  await page.goto('/guides/getting-started', { waitUntil: 'networkidle' });
  const nodes = page.locator('.example .angular-flow__node');
  await expect(nodes).toHaveCount(4);
  await page.getByRole('button', { name: 'Add a step' }).click();
  await expect(nodes).toHaveCount(5);
  await expect(nodes.last()).toHaveText('Name it');
});

test('a live node can be dragged', async ({ page }) => {
  await page.goto('/guides/custom-nodes', { waitUntil: 'networkidle' });
  const node = page.locator('.example').first().locator('.angular-flow__node[data-id="first"]');
  await node.scrollIntoViewIfNeeded();
  const before = await node.boundingBox();
  if (!before) throw new Error('The node is not on the screen.');
  await page.mouse.move(before.x + 40, before.y + 14);
  await page.mouse.down();
  await page.mouse.move(before.x + 90, before.y + 94, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await node.boundingBox())?.y).not.toBe(before.y);
});

test.describe('the loom of the first page', () => {
  const cloth = (page: Page) =>
    page.locator('app-cloth-node .cloth').evaluate((element) => getComputedStyle(element).backgroundImage);
  const middle = async (page: Page, selector: string): Promise<[number, number]> => {
    const box = await page.locator(selector).first().boundingBox();
    if (!box) throw new Error(`${selector} is not on the screen.`);
    return [box.x + box.width / 2, box.y + box.height / 2];
  };

  test('is drawn by the server, with its threads', async ({ request }) => {
    const html = await (await request.get('/')).text();
    expect(html.match(/class="thread-yarn"/g)).toHaveLength(5);
    expect(html).toContain('data:image/svg+xml');
  });

  test('weaves what is threaded, and takes a thread out with a key', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const before = await cloth(page);
    await page.mouse.move(...(await middle(page, '[data-id="linen"] .angular-flow__handle')));
    await page.mouse.down();
    await page.mouse.move(...(await middle(page, 'app-cloth-node .angular-flow__handle')), { steps: 8 });
    await page.mouse.up();
    await expect(page.locator('.thread')).toHaveCount(6);
    await expect.poll(() => cloth(page)).not.toBe(before);

    await page.locator('.angular-flow__edge').last().focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Delete');
    await expect(page.locator('.thread')).toHaveCount(5);
    await expect.poll(() => cloth(page)).toBe(before);
  });

  test('has a draft for the keyboard', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const cells = page.locator('.cells button');
    await cells.first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(cells.nth(8)).toBeFocused();
    const pressed = await cells.nth(8).getAttribute('aria-pressed');
    await page.keyboard.press('Space');
    await expect(cells.nth(8)).toHaveAttribute('aria-pressed', pressed === 'true' ? 'false' : 'true');
  });
});

test('the net recalculates one knot and its four cords', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('.pull').scrollIntoViewIfNeeded();
  const knot = page.locator('app-knot').nth(37);
  await knot.scrollIntoViewIfNeeded();
  const box = await knot.boundingBox();
  if (!box) throw new Error('The knot is not on the screen.');
  await page.mouse.move(box.x + 8, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 50, { steps: 8 });
  await expect(page.locator('app-net .net-count')).toHaveText('1 of 90 knots and 4 of 159 cords were recalculated.');
  await page.mouse.up();
});

test('the tangle is arranged in WebAssembly', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('.heavy').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Untangle' }).click();
  await expect(page.locator('app-heavy .net-count')).toContainText('with WebAssembly', { timeout: 20_000 });
});

test('the search finds an export and goes there', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.keyboard.press('Control+k');
  await page.getByRole('searchbox').fill('injectflow');
  await expect(page.locator('app-search li').first()).toContainText('injectFlow');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/reference\/primitives#injectFlow$/);
});

test('the picker goes to the same page of another version, or to its first page', async ({ page }) => {
  // The other version is a stand-in: versions.mjs builds the real ones.
  await page.route('**/versions.json', (route) =>
    route.fulfill({ json: [{ version: '9.9', path: '' }, { version: '1.0', path: 'v1.0/' }] }),
  );
  await page.route('**/v1.0/**', (route) =>
    new URL(route.request().url()).pathname.includes('agents')
      ? route.fulfill({ status: 404, body: '' })
      : route.fulfill({ contentType: 'text/html', body: '<h1>The old one</h1>' }),
  );
  const picker = page.getByRole('combobox', { name: 'Version of Wireloom' });
  await page.goto('/guides/theming', { waitUntil: 'networkidle' });
  await picker.selectOption('1.0');
  await expect(page).toHaveURL(/\/v1\.0\/guides\/theming$/);
  await page.goto('/guides/agents', { waitUntil: 'networkidle' });
  await picker.selectOption('1.0');
  await expect(page).toHaveURL(/\/v1\.0\/$/);
});

test('a link to a heading stays on the page', async ({ page }) => {
  await page.goto('/guides/theming', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    document.body.setAttribute('data-kept', '');
  });
  await page.locator('.on-page a').last().click();
  await expect(page).toHaveURL(/#/);
  await expect(page.locator('body')).toHaveAttribute('data-kept', '');
});

for (const path of ['/nothing', '/guides/of-nothing', '/examples/of-nothing']) {
  test(`${path} is a 404 that says so`, async ({ page }) => {
  const response = await page.goto(path, { waitUntil: 'networkidle' });
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This thread leads nowhere');
});
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const path of ['/', '/examples', '/examples/agent-studio', '/guides/custom-edges', '/404']) {
    test(`${path} has no accessibility violation in ${colorScheme} colors`, async ({ page }) => {
      await page.addInitScript((theme) => {
        localStorage.setItem('wireloom-theme', theme);
      }, colorScheme);
      await page.goto(path, { waitUntil: 'networkidle' });
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes.slice(0, 3).map(({ html }) => html.slice(0, 160))])).toEqual([]);
    });
  }
}

for (const path of ['/', '/examples', '/guides/custom-edges', '/reference/core']) {
  test(`${path} fits a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path, { waitUntil: 'networkidle' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}

test('the studio runs until a person has to decide', async ({ page }) => {
  await page.goto('/examples/agent-studio', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const approve = page.getByRole('button', { name: 'Approve and send' });
  await expect(approve).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('.answer')).toContainText('the shipping is on us.');
  await approve.click();
  await expect(page.getByRole('button', { name: 'Run again' })).toBeVisible();
});

test('a plus on an edge puts a step between two others', async ({ page }) => {
  await page.goto('/examples/insert-step', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Insert a step here' }).first().click();
  await expect(page.locator('.example .angular-flow__node')).toHaveCount(4);
  await expect(page.locator('.example .angular-flow__edge')).toHaveCount(3);
});

test('a slider of the mixer changes the picture behind it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/examples/light-mixer', { waitUntil: 'networkidle' });
  const picture = () =>
    page.locator('app-screen-node canvas').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  await page.waitForTimeout(200);
  const before = await picture();
  expect(await picture()).toBe(before);
  await page.getByLabel('How many').first().fill('5');
  await expect.poll(picture).not.toBe(before);
});

test('a card of the board takes another dye from its toolbar', async ({ page }) => {
  await page.goto('/examples/mood-board', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Iris' }).click();
  await expect(page.locator('[data-id="sea"] .board-card')).toHaveAttribute('style', /a58bff/);
});
