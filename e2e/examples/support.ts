// What the specs of the groups share. `test` fails when a page writes to the console, and `pages()` opens every
// page of a group, so that a new one is covered without an entry.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * What a browser without a graphics card says about itself: Chromium when it shows a canvas with WebGL, and Firefox when
 * it has none and the edges are drawn without it.
 */
export const DRIVER =
  /^\[\.WebGL-0x[0-9a-f]+\]GL Driver Message \(OpenGL, Performance, |^\[JavaScript Warning: "Failed to create WebGL context: /;

export const test = base.extend<{ silent: undefined }>({
  silent: [
    async ({ page }, use) => {
      const output: string[] = [];
      page.on('console', (message) => {
        if (!DRIVER.test(message.text())) output.push(`${message.type()}: ${message.text()}`);
      });
      page.on('pageerror', (error) => output.push(error.message));
      await use(undefined);
      expect(output).toEqual([]);
    },
    { auto: true },
  ],
});

export const nodes = (page: Page): Locator => page.locator('.angular-flow__node');
export const edges = (page: Page): Locator => page.locator('.angular-flow__edge');
export const node = (page: Page, id: string): Locator => page.locator(`.angular-flow__node[data-id="${id}"]`);
export const handle = (at: Locator, position: string): Locator =>
  at.locator(`.angular-flow__handle-${position}`).first();
export const selected = (page: Page): Locator => page.locator('.angular-flow__node.selected');
export const viewport = (page: Page): Promise<string | null> =>
  page.locator('.angular-flow__viewport').first().getAttribute('style');

/** Waits until the browser has drawn what has happened so far. */
export async function painted(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/** Opens an example and waits for its flow, and for its nodes, which are shown once they are measured. */
export async function open(page: Page, name: string): Promise<void> {
  await page.goto(`/examples/${name}`);
  await expect(page.locator('.angular-flow__pane').first()).toBeVisible();
  // Some pages start without a node, or with all of them hidden by the application. The time is for a page with
  // hundreds of nodes on a busy machine: how fast it is, e2e/bench measures.
  await expect
    .poll(() => nodes(page).evaluateAll((all) => all.every((each) => getComputedStyle(each).visibility !== 'hidden')), {
      timeout: 20_000,
    })
    .toBe(true);
  await painted(page);
}

export async function center(at: Locator): Promise<Point> {
  const box = await at.boundingBox();
  if (!box) throw new Error('not on the page');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Presses the pointer at `from` and moves it to `to`. With `hold` it stays down. */
export async function drag(page: Page, from: Point, to: Point, { hold = false } = {}): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  if (!hold) await page.mouse.up();
}

/** What axe finds in the flows of the page, without the colour contrast e2e/a11y lets pass. */
async function scan(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).include('wire-loom').analyze();
  return violations.flatMap((violation) =>
    violation.nodes.flatMap(({ target, html }) => {
      const element = target.join(' ');
      if (violation.id === 'color-contrast') {
        // The known findings of e2e/a11y, matched by the element as scan.spec.ts does: a button a page puts into a panel
        // or a toolbar (G14), the label of an edge (G15).
        if (html.startsWith('<button type="button">')) return [];
        if (element.includes('.angular-flow__edge-textwrapper')) return [];
      }
      return [`${violation.id}: ${element} (${violation.help})`];
    }),
  );
}

/** For each page of a group: it renders, writes nothing to the console and has no new accessibility finding. */
export function pages(group: string): void {
  const directory = fileURLToPath(new URL(`../../apps/examples/src/app/examples/${group}`, import.meta.url));
  // `<name>/<name>.ts` is a page, as tools/examples/generate-routes.mjs reads it.
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    test(`${entry.name} renders`, async ({ page }) => {
      await open(page, entry.name);
      expect(await scan(page)).toEqual([]);
    });
  }
}
