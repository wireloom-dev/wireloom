// The developer tools in the page of the group, which asks for them with `provideDevtools()`, and what is left of
// them in applications built for production.
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { center, drag, expect, node, open, pages, test } from './support';

pages('devtools');

const TABS = ['Nodes', 'Edges', 'Viewport', 'Log', 'Input', 'Commands', 'Performance'];
const panel = (page: Page) => page.getByRole('tabpanel');
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

async function move(page: Page, id: string): Promise<void> {
  const from = await center(node(page, id));
  await drag(page, from, { x: from.x + 40, y: from.y + 20 });
}

test('the inspector follows a node while it is dragged', async ({ page }) => {
  await open(page, 'flow-devtools');
  await panel(page)
    .getByRole('button', { name: /^check/ })
    .click();
  const value = panel(page).locator('pre');
  await expect(value).toContainText('retries: 3');
  await expect(value).toContainText('x: 40');
  const from = await center(node(page, 'check'));
  await drag(page, from, { x: from.x + 40, y: from.y }, { hold: true });
  await expect(value).toContainText('dragging: true');
  await expect(value).not.toContainText('x: 40\n');
  await page.mouse.up();
  await expect(value).not.toContainText('dragging: true');
});

test('the log has a drag as one line, and its undo', async ({ page }) => {
  await open(page, 'flow-devtools');
  await tab(page, 'Log').click();
  await move(page, 'order');
  const drags = panel(page).getByRole('listitem').filter({ hasText: 'gesture node-drag' });
  await expect(drags).toHaveCount(1);
  await expect(drags).toContainText('by user');
  await expect(drags).toContainText('committed');
  await node(page, 'order').focus();
  // As the flow reads `Mod`: by the browser, not by the machine it runs on.
  const mod = await page.evaluate(() => (navigator.userAgent.includes('Mac') ? 'Meta' : 'Control'));
  await page.keyboard.press(`${mod}+z`);
  await expect(panel(page).getByRole('listitem').first()).toContainText('by history');
});

test('the commands are there with their keys, and the numbers over the flow', async ({ page }) => {
  await open(page, 'flow-devtools');
  await tab(page, 'Commands').click();
  await expect(panel(page).getByRole('row', { name: /history\.undo/ })).toContainText('Mod+z');
  await tab(page, 'Performance').click();
  await panel(page).getByRole('checkbox').check();
  await expect(page.locator('[data-wl-devtools-overlay]')).toContainText(/[1-9]\d* fps/);
});

test('the keyboard goes through the tabs', async ({ page }) => {
  await open(page, 'flow-devtools');
  await tab(page, 'Nodes').focus();
  for (const name of [...TABS.slice(1), 'Nodes']) {
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, name)).toBeFocused();
    await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
    await expect(panel(page)).toHaveAccessibleName(name);
  }
});

// Every tab with something in it, and no finding let pass: `pages()` lets some of the buttons of a page pass.
for (const colorScheme of ['light', 'dark'] as const) {
  for (const name of TABS) {
    test(`axe finds nothing in the tab ${name}, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await open(page, 'flow-devtools');
      // The panel follows the colour scheme of the page, and this page has none of its own.
      await page.evaluate((scheme) => {
        document.documentElement.style.colorScheme = scheme;
      }, colorScheme);
      await tab(page, name).click();
      await move(page, 'order');
      if (['Nodes', 'Edges', 'Log'].includes(name)) await panel(page).locator('li button').first().click();
      const { violations } = await new AxeBuilder({ page }).include('wl-devtools').analyze();
      expect(violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id} ${target.join(' ')}`))).toEqual([]);
    });
  }
}

/** The bytes of `@wireloom/devtools` in an application of `packages/devtools/production`, built by the CLI. */
async function bytesIn(application: string, output: string): Promise<{ bytes: number; code: string }> {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const cli = createRequire(`${root}package.json`).resolve('@angular/cli/bin/ng.js');
  const directory = 'packages/devtools/production';
  await promisify(execFile)(
    process.execPath,
    [
      cli,
      'build',
      'examples',
      `--browser=${directory}/${application}.test-d.ts`,
      `--ts-config=${directory}/tsconfig.json`,
      `--output-path=${output}`,
      '--stats-json',
    ],
    { cwd: root },
  );
  const stats = JSON.parse(await readFile(`${output}/browser-stats.json`, 'utf8')) as {
    outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }>;
  };
  const outputs = Object.entries(stats.outputs);
  const code = await Promise.all(
    outputs.filter(([file]) => file.endsWith('.js')).map(([file]) => readFile(`${output}/browser/${file}`, 'utf8')),
  );
  const bytes = outputs
    .flatMap(([, { inputs }]) => Object.entries(inputs))
    .filter(([file]) => file.includes('dist/devtools/'))
    .reduce((sum, [, { bytesInOutput }]) => sum + bytesInOutput, 0);
  return { bytes, code: code.join('\n') };
}

// What a build holds is the same for each browser, so one of them is enough.
test('a production build has the panel only when it is asked for', async ({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'nothing here depends on the browser');
  test.setTimeout(300_000);
  const build = (application: string) => bytesIn(application, testInfo.outputPath(application));

  const leftOut = await build('left-out');
  expect(leftOut.bytes).toBe(0);
  expect(leftOut.code).not.toContain('wl-devtools');

  // `<wl-devtools>` without the switch: the empty element and nothing of the panel.
  const forgotten = await build('forgotten');
  expect(forgotten.bytes).toBeLessThan(1000);
  expect(forgotten.code).not.toContain('Developer tools of');

  const askedFor = await build('asked-for');
  expect(askedFor.bytes).toBeGreaterThan(10_000);
  expect(askedFor.code).toContain('Developer tools of');
});
