import type { Page } from '@playwright/test';
import { DRIVER, center, drag, edges, expect, node, open, pages, painted, test as base, viewport } from './support';

// One after the other: without a graphics card every page draws its moving dashes in software, and some of them at once
// leave none enough time.
base.describe.configure({ mode: 'default' });

pages('renderer-webgl');

/** What a browser says of itself, not of the page. Everything else fails a test, as in the other specs. */
const OF_THE_BROWSER = [
  DRIVER,
  // Firefox, when a flow gives its context back, and when a test takes it.
  /^\[JavaScript Warning: "WebGL context was lost\."/,
];

const test = base.extend({
  silent: async ({ page }, use) => {
    const output: string[] = [];
    page.on('console', (message) => {
      if (!OF_THE_BROWSER.some((known) => known.test(message.text()))) output.push(message.text());
    });
    page.on('pageerror', (error) => output.push(error.message));
    await use(undefined);
    expect(output).toEqual([]);
  },
});

const LAYERS = ['WebGL', 'a canvas', 'SVG'];
const readout = (page: Page) => page.locator('output');

/** What a person sees between the nodes 0 and 12, where edge 0 is: how many pixels are not the background. */
async function ink(page: Page): Promise<number> {
  const from = await center(node(page, '0'));
  const to = await center(node(page, '12'));
  const clip = { x: from.x - 6, y: (from.y + to.y) / 2 - 3, width: 12, height: 6 };
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    // Not every browser of the suite has an `OffscreenCanvas`.
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no context');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let count = 0;
    for (let at = 0; at < pixels.length; at += 4) if (Math.abs((pixels[at] ?? 0) - (pixels[0] ?? 0)) > 8) count++;
    return count;
  }, png);
}

const choose = async (page: Page, layer: string) => {
  await page.getByLabel('Edges are drawn with').selectOption(layer);
  await expect(edges(page)).toHaveCount(layer === 'SVG' ? 200 : 0);
  await painted(page);
};

/** Takes the context of the flow away, as a browser does. `false` where there is no WebGL. */
const lose = (page: Page): Promise<boolean> =>
  page.locator('.angular-flow__viewport-back > canvas').evaluate((element: HTMLCanvasElement) => {
    const lost = element.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    lost?.loseContext();
    return lost !== undefined && lost !== null;
  });

for (const layer of LAYERS) {
  test(`webgl-edges: with ${layer} an edge is seen, clicked, and follows its node`, async ({ page }) => {
    await open(page, 'webgl-edges');
    await choose(page, layer);
    await expect.poll(() => ink(page)).toBeGreaterThan(3);
    const from = await center(node(page, '0'));
    const to = await center(node(page, '12'));
    await page.mouse.click(from.x, (from.y + to.y) / 2);
    await expect(readout(page)).toHaveText('selected: 0');
    await page.mouse.click(from.x + 60, (from.y + to.y) / 2);
    await expect(readout(page)).toHaveText('selected: none');
    // Down and up again, and in between the line is longer.
    await drag(page, to, { x: to.x, y: to.y + 40 });
    await painted(page);
    await expect.poll(() => ink(page)).toBeGreaterThan(3);
    expect((await center(node(page, '12'))).y).toBeGreaterThan(to.y + 20);
  });
}

test('webgl-edges: the edges stay when the browser takes the context away, also while the flow is moved', async ({
  page,
  browserName,
}) => {
  await open(page, 'webgl-edges');
  await choose(page, 'WebGL');
  const before = await viewport(page);
  const { x, y } = await center(node(page, '0'));
  // Between the first column and the others is nothing.
  await drag(page, { x: x + 60, y: y + 20 }, { x: x + 80, y: y + 40 }, { hold: true });
  const isWebgl = await lose(page);
  // Every browser of the suite has it, on a graphics card or in software, except Firefox where there is no card. Then
  // the edges are drawn without it from the start, and stay as well.
  const canWebgl = await page.evaluate(() => document.createElement('canvas').getContext('webgl2') !== null);
  expect(canWebgl || browserName === 'firefox', browserName).toBe(true);
  expect(isWebgl, browserName).toBe(canWebgl);
  await page.mouse.move(x + 90, y + 50);
  await expect.poll(() => ink(page)).toBeGreaterThan(3);
  await page.mouse.up();
  await expect.poll(() => viewport(page)).not.toBe(before);
  await expect.poll(() => ink(page)).toBeGreaterThan(3);
});

test('webgl-edges: another number of edges', async ({ page }) => {
  // How fast it is, e2e/bench measures. In software one picture of 2,000 edges takes seconds.
  test.setTimeout(120_000);
  await open(page, 'webgl-edges');
  await page.getByLabel('Number of edges').selectOption('2000');
  await expect(page.locator('[role="group"]', { hasText: '2000 edges' })).toHaveCount(1);
  const before = await viewport(page);
  const { x, y } = await center(node(page, '0'));
  await drag(page, { x: x + 60, y: y + 20 }, { x: x + 100, y: y + 40 });
  await expect.poll(() => viewport(page)).not.toBe(before);
  await expect.poll(() => ink(page), { timeout: 60_000 }).toBeGreaterThan(3);
});
