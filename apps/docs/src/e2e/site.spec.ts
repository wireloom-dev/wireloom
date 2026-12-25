// Every page of the site: rendered before the browser, taken over without a word on the console.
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
const paths = ['/', ...guides.map((slug) => `/guides/${slug}`), ...references.map((id) => `/reference/${id}`)];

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
    expect(said).toEqual([]);

    // The development build reports what it took over, and any node it could not.
    await page.goto(`${developmentUrl}${path}`, { waitUntil: 'networkidle' });
    await expect.poll(() => said.filter((line) => line.startsWith('Angular hydrated'))).toHaveLength(1);
    // Lit says that it is in development mode, on the page of the A2UI plugin, whose renderer brings it.
    expect(said.filter((line) => !/^(Angular |Lit is in dev mode\.)/.test(line))).toEqual([]);
    expect(said.join('\n')).toContain(' 0 component(s) were skipped');
  });
}

test('a live example answers after hydration', async ({ page }) => {
  await page.goto('/guides/getting-started', { waitUntil: 'networkidle' });
  const nodes = page.locator('.example .angular-flow__node');
  await expect(nodes).toHaveCount(4);
  await page.getByRole('button', { name: 'set nodes' }).click();
  await expect(nodes).toHaveText(['Node a', 'Node b']);
});

test('a live node can be dragged', async ({ page }) => {
  await page.goto('/guides/custom-nodes', { waitUntil: 'networkidle' });
  const node = page.locator('.example').first().locator('.angular-flow__node[data-id="1"]');
  await node.scrollIntoViewIfNeeded();
  const before = await node.boundingBox();
  if (!before) throw new Error('The node is not on the screen.');
  await page.mouse.move(before.x + 10, before.y + 10);
  await page.mouse.down();
  await page.mouse.move(before.x + 60, before.y + 90, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await node.boundingBox())?.y).not.toBe(before.y);
});
