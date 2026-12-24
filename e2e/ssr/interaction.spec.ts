// A hydrated flow is a flow: everything works on the elements the server sent.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { compare, hydrate } from './expect-hydrates';

const centre = async (of: Locator) => {
  const { x, y, width, height } = (await of.boundingBox()) ?? { x: NaN, y: NaN, width: 0, height: 0 };
  return { x: x + width / 2, y: y + height / 2 };
};

async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x / 2, from.y + by.y / 2, { steps: 4 });
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 4 });
  await page.mouse.up();
}

const flows = [
  { name: 'sized', node: 1, from: 0, to: 5, edges: 5 },
  { name: 'headless', node: 1, from: 0, to: 2, edges: 2 },
];

for (const { name, node: at, from, to, edges } of flows) {
  test.describe(`/${name} after hydration`, () => {
    test.beforeEach(async ({ page }) => {
      expect((await hydrate(page, `/${name}`)).problems).toEqual([]);
    });
    test.afterEach(async ({ page }) => {
      expect((await compare(page)).replaced).toEqual([]);
    });

    test('a click selects', async ({ page }) => {
      const nodes = page.locator('.wl-node');
      await nodes.nth(at).click({ position: { x: 12, y: 12 } });
      await expect(nodes.nth(at)).toHaveClass(/\bselected\b/);
      await expect(page.locator('.wl-node.selected')).toHaveCount(1);
    });

    test('a node is dragged, and its edges follow', async ({ page }) => {
      const node = page.locator('.wl-node').nth(at);
      const lines = page.locator('.wl-edge path:first-of-type');
      const paths = await lines.evaluateAll((all) => all.map((path) => path.getAttribute('d')));
      const start = await centre(node);
      await drag(page, start, { x: 40, y: 30 });
      const end = await centre(node);
      // As upstream, the drag begins where the pointer has crossed the threshold, here after the first step of four.
      expect(end.x - start.x).toBeCloseTo(40 - 5, 0);
      expect(end.y - start.y).toBeCloseTo(30 - 3.75, 0);
      expect(await lines.evaluateAll((all) => all.map((path) => path.getAttribute('d')))).not.toEqual(paths);
    });

    test('a drag of the pane pans', async ({ page }) => {
      const node = page.locator('.wl-node').first();
      const start = await centre(node);
      const frame = (await page.locator('.frame').boundingBox()) ?? { x: 0, y: 0, height: 0 };
      await drag(page, { x: frame.x + 12, y: frame.y + 12 }, { x: 60, y: 45 });
      const end = await centre(node);
      expect(end.x - start.x).toBeCloseTo(60, 0);
      expect(end.y - start.y).toBeCloseTo(45, 0);
    });

    test('the wheel zooms', async ({ page }) => {
      const node = page.locator('.wl-node').first();
      const before = (await node.boundingBox())?.width ?? NaN;
      await page.mouse.move(400, 240);
      await page.mouse.wheel(0, 200);
      await expect.poll(async () => (await node.boundingBox())?.width).toBeLessThan(before - 1);
    });

    test('two handles are connected', async ({ page }) => {
      const node = page.locator('.wl-node');
      const source = await centre(node.nth(from).locator('.wl-handle').last());
      const target = await centre(node.nth(to).locator('.wl-handle').first());
      await expect(page.locator('.wl-edge')).toHaveCount(edges);
      await drag(page, source, { x: target.x - source.x, y: target.y - source.y });
      await expect(page.locator('.wl-edge')).toHaveCount(edges + 1);
    });
  });
}

test('/headless after hydration: a corner resizes the node', async ({ page }) => {
  await hydrate(page, '/headless');
  const node = page.locator('.wl-node').first();
  const before = await node.boundingBox();
  await drag(page, await centre(node.locator('.corner')), { x: 30, y: 20 });
  const after = await node.boundingBox();
  expect((after?.width ?? 0) - (before?.width ?? 0)).toBeCloseTo(30, 0);
  expect((after?.height ?? 0) - (before?.height ?? 0)).toBeCloseTo(20, 0);
});

test('/components after hydration: the buttons of the controls work', async ({ page }) => {
  await hydrate(page, '/components');
  const node = page.locator('.wl-node').first();
  const before = (await node.boundingBox())?.width ?? NaN;
  await page.locator('.angular-flow__controls-zoomout').first().click();
  await expect.poll(async () => (await node.boundingBox())?.width).toBeLessThan(before - 1);
});

test('/portals after hydration: a toolbar and a label still belong to their node and edge', async ({ page }) => {
  expect((await hydrate(page, '/portals')).problems).toEqual([]);
  await page.getByRole('button', { name: 'Tool of b' }).click();
  await expect(page.getByRole('button', { name: 'Tool of b' })).toHaveText('Tool of b: 1');
  await expect(page.getByRole('button', { name: 'Tool of a:' })).toHaveText('Tool of a: 0');
  await page.getByText('Label of a-c', { exact: true }).click();
  await expect(page.locator('.wl-edge').nth(1)).toHaveClass(/\bselected\b/);
  expect((await compare(page)).replaced).toEqual([]);
});
