// Incremental hydration of a part of a flow: each additional component waits in a `@defer (hydrate …)` of its own, in
// a flow that has hydrated. In both authoring modes, server-rendered and prerendered.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { compare, holdScripts, listen, open, settle } from './expect-hydrates';
import { MODES } from './pages';
import { developmentUrl } from './playwright.config';

const flows = [
  { name: 'deferred-parts', node: 'a', edge: 'a-b', nodes: 2 },
  { name: 'deferred-headless-parts', node: 'one', edge: 'one-two', nodes: 3 },
] as const;

const widthOf = async (of: Locator): Promise<number> => (await of.boundingBox())?.width ?? NaN;

for (const { mode, base } of MODES) {
  for (const { name, node, edge, nodes } of flows) {
    test.describe(`/${name}, ${mode}`, () => {
      const first = (page: Page) => page.locator('.wl-node').first();

      /** The page with a flow that has hydrated and parts that have not. */
      async function setup(page: Page): Promise<() => Promise<void>> {
        const problems = listen(page);
        await open(page, `${developmentUrl}${base}${name}`);
        await settle(page);
        await expect(page.locator('.wl-node')).toHaveCount(nodes);
        // What the server made stays while nobody needs it.
        for (const part of ['background', 'controls', 'minimap']) {
          await expect(page.locator(`wl-${part}[ngh]`)).toBeVisible();
        }
        await expect(page.locator('wl-node-resizer[ngh]')).not.toHaveCount(0);
        await expect(page.locator('app-press[ngh]')).toHaveCount(nodes + 1);
        expect((await compare(page)).replaced).toEqual([]);
        // At the end: whatever hydrated did so in place.
        return async () => {
          const { replaced, twice, jumped, flashed } = await compare(page);
          expect({ problems: await problems(), replaced, twice }).toEqual({ problems: [], replaced: [], twice: [] });
          test.info().annotations.push({ type: 'moved', description: JSON.stringify({ jumped, flashed }) });
        };
      }

      test('the background', async ({ page }) => {
        const inPlace = await setup(page);
        const pattern = page.locator('wl-background pattern');
        const before = await pattern.getAttribute('x');
        await page.getByRole('button', { name: 'Hydrate the background' }).click();
        await expect(page.locator('wl-background')).not.toHaveAttribute('ngh');
        await settle(page);
        await expect(pattern).toHaveAttribute('x', before ?? '');
        await page.mouse.move(400, 440);
        await page.mouse.down();
        await page.mouse.move(430, 430, { steps: 4 });
        await page.mouse.up();
        await expect(pattern).not.toHaveAttribute('x', before ?? '');
        await inPlace();
      });

      test('the controls: the click that hydrates them zooms', async ({ page }) => {
        const inPlace = await setup(page);
        const width = await widthOf(first(page));
        const zoomOut = page.locator('.angular-flow__controls-zoomout');
        await zoomOut.click();
        await expect(page.locator('wl-controls')).not.toHaveAttribute('ngh');
        await expect.poll(() => widthOf(first(page))).toBeCloseTo(width / 1.2, 0);
        await zoomOut.click();
        await expect.poll(() => widthOf(first(page))).toBeCloseTo(width / 1.2 ** 2, 0);
        await expect(page.locator('output')).toHaveText('heard:');
        await inPlace();
      });

      test('the minimap: a click hydrates it, and then a click is told and a drag pans', async ({ page }) => {
        const inPlace = await setup(page);
        const minimap = page.locator('wl-minimap');
        await minimap.click({ position: { x: 5, y: 5 } });
        await expect(minimap).not.toHaveAttribute('ngh');
        await settle(page);
        // The first click is not told: plan/icr/WP-311-minimap-replay.md.
        await minimap.click({ position: { x: 5, y: 5 } });
        await expect(page.locator('output')).toHaveText('heard: minimap');
        const before = await first(page).boundingBox();
        const { x, y } = (await minimap.boundingBox()) ?? { x: NaN, y: NaN };
        await page.mouse.move(x + 100, y + 75);
        await page.mouse.down();
        await page.mouse.move(x + 110, y + 80, { steps: 4 });
        await page.mouse.up();
        expect((await first(page).boundingBox())?.x).toBeLessThan((before?.x ?? NaN) - 1);
        await inPlace();
      });

      test('the node resizer: the click that hydrates it selects the node, and then it resizes', async ({ page }) => {
        const inPlace = await setup(page);
        const corner = first(page).locator('.angular-flow__resize-control.handle.bottom.right');
        await corner.click();
        await expect(first(page).locator('wl-node-resizer')).not.toHaveAttribute('ngh');
        await expect(first(page)).toHaveClass(/\bselected\b/);
        await settle(page);
        const width = await widthOf(first(page));
        const { x, y } = (await corner.boundingBox()) ?? { x: NaN, y: NaN };
        await page.mouse.move(x + 2, y + 2);
        await page.mouse.down();
        await page.mouse.move(x + 32, y + 22, { steps: 4 });
        await page.mouse.up();
        expect(await widthOf(first(page))).toBeGreaterThan(width + 20);
        await inPlace();
      });

      for (const [what, id] of [
        ['node', node],
        ['edge', edge],
      ] as const) {
        test(`the content of the ${what} toolbar: the click that hydrates it is handled once`, async ({ page }) => {
          const inPlace = await setup(page);
          const button = page.getByRole('button', { name: `Tool of ${id}:` });
          await button.click();
          await expect(button).toHaveText(`Tool of ${id}: 1`);
          await button.click();
          await expect(button).toHaveText(`Tool of ${id}: 2`);
          await inPlace();
        });
      }

      test('a click before any script has come reaches the part it was on', async ({ page }) => {
        const release = await holdScripts(page);
        await page.goto(`${developmentUrl}${base}${name}`, { waitUntil: 'commit' });
        const tool = page.getByRole('button', { name: `Tool of ${node}:` });
        await tool.click();
        const width = await widthOf(first(page));
        await page.locator('.angular-flow__controls-zoomout').click();
        // Not before: Firefox warns when a test measures a page that still loads. The application comes only now.
        const problems = listen(page);
        release();
        await expect(tool).toHaveText(`Tool of ${node}: 1`);
        await expect.poll(() => widthOf(first(page))).toBeCloseTo(width / 1.2, 0);
        expect(await problems()).toEqual([]);
      });
    });
  }

  test(`/deferred-flows, ${mode}: they hydrate in any order, and each keeps its own picture`, async ({ page }) => {
    const problems = listen(page);
    await open(page, `${developmentUrl}${base}deferred-flows`);
    await settle(page);
    /** Whether what refers to an id finds it, and in its own flow. */
    const strangers = () =>
      page.evaluate(() => {
        const wrong: string[] = [];
        for (const flow of document.querySelectorAll('[data-testid]')) {
          if (!flow.querySelector('.wl-flow') || flow.closest('.wl-flow')) continue;
          const refer = (name: string, id: string | undefined) => {
            const found = id ? document.getElementById(id) : null;
            if (!found || !flow.contains(found)) wrong.push(`${flow.getAttribute('data-testid') ?? ''}: ${name}`);
          };
          const idIn = (value: string | null | undefined) => /#([^')]+)/.exec(value ?? '')?.[1];
          refer('pattern', idIn(flow.querySelector('wl-background rect')?.getAttribute('fill')));
          refer('marker', idIn(flow.querySelector('.angular-flow__edge-path')?.getAttribute('marker-end')));
          refer('minimap', flow.querySelector('wl-minimap svg')?.getAttribute('aria-labelledby') ?? undefined);
          refer('node', flow.querySelector('.wl-node')?.getAttribute('aria-describedby') ?? undefined);
        }
        return wrong;
      });
    expect(await strangers()).toEqual([]);

    // The third one is a flow already, the first one still waits.
    const second = page.getByTestId('second');
    await second.locator('.wl-node').first().click();
    await expect(second).not.toHaveAttribute('ngh');
    await expect(second.locator('.wl-node').first()).toHaveClass(/\bselected\b/);
    await settle(page);
    expect(await strangers()).toEqual([]);

    await page.getByTestId('first').locator('.wl-node').first().click();
    await expect(page.getByTestId('first').locator('.wl-node').first()).toHaveClass(/\bselected\b/);
    await settle(page);
    expect(await strangers()).toEqual([]);
    const { replaced, twice } = await compare(page);
    expect({ problems: await problems(), replaced, twice }).toEqual({ problems: [], replaced: [], twice: [] });
  });
}
