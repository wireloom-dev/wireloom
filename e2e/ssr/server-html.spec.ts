// What the server sends, looked at by a browser that runs no script.
import { expect, test, type Page } from '@playwright/test';
import { KNOWN, expectFindings } from './known-findings';
import { MEASURED_PAGES, MODES, SIZED_PAGES } from './pages';

test.use({ javaScriptEnabled: false });

/** The size of the container of each flow, see `frame` in apps/ssr-fixture/src/app/graph.ts. */
const frame = { width: 800, height: 480 };

/** The flows of the page as they are drawn, in pixels from the corner of their own container. */
export function drawn(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('.wl-flow')].map((flow) => {
      const origin = flow.getBoundingClientRect();
      const boxOf = (element: Element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left - origin.left, y: top - origin.top, width, height };
      };
      const viewport = flow.querySelector('.wl-viewport');
      const matrix = new DOMMatrix(viewport ? getComputedStyle(viewport).transform : undefined);
      const handles = [...flow.querySelectorAll('.wl-handle')].map(boxOf);
      return {
        size: [origin.width, origin.height],
        viewport: { x: matrix.e, y: matrix.f, zoom: matrix.a },
        nodes: [...flow.querySelectorAll('.wl-node')].map((node) => ({
          ...boxOf(node),
          visible: getComputedStyle(node).visibility === 'visible',
        })),
        edges: [...flow.querySelectorAll('.wl-edge')].map((edge) => {
          const path = edge.querySelector('path');
          const to = path?.getScreenCTM();
          if (!path?.getAttribute('d') || !to) return null;
          // How far each end is from the handle next to it.
          return [0, path.getTotalLength()].map((at) => {
            const end = path.getPointAtLength(at).matrixTransform(to);
            const [x, y] = [end.x - origin.left, end.y - origin.top];
            const away = handles.map((box) =>
              Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height)),
            );
            return Math.min(...away);
          });
        }),
      };
    }),
  );
}

for (const { mode, context, base } of MODES) {
  test.describe(`${mode} HTML`, () => {
    for (const { name, nodes, edges, flows, portals } of SIZED_PAGES) {
      test(`${name}: every node in its place, every edge, the fitted viewport`, async ({ page }) => {
        await page.goto(base + name);
        await expect(page.locator('app-root')).toHaveAttribute('ng-server-context', context);
        const all = await drawn(page);
        expect(all).toHaveLength(flows);
        for (const flow of all) {
          expect(flow.size).toEqual([frame.width, frame.height]);
          const { x, y, zoom } = flow.viewport;

          // The graph is in the middle, inside the container and touching the padding of one pair of sides.
          const left = Math.min(...nodes.map((box) => box[0]));
          const right = Math.max(...nodes.map((box) => box[0] + box[2]));
          const top = Math.min(...nodes.map((box) => box[1]));
          const bottom = Math.max(...nodes.map((box) => box[1] + box[3]));
          expect(x + ((left + right) / 2) * zoom).toBeCloseTo(frame.width / 2, 1);
          expect(y + ((top + bottom) / 2) * zoom).toBeCloseTo(frame.height / 2, 1);
          const filled = Math.max(((right - left) * zoom) / frame.width, ((bottom - top) * zoom) / frame.height);
          // 2 is the largest zoom of a flow.
          expect(filled > 0.7 || Math.abs(zoom - 2) < 0.001, `the graph fills ${String(filled)}`).toBe(true);
          expect(filled).toBeLessThan(1);

          expect(flow.nodes.map((node) => node.visible)).toEqual(nodes.map(() => true));
          flow.nodes.forEach((node, at) => {
            const [nodeX = 0, nodeY = 0, width = 0, height = 0] = nodes[at] ?? [];
            expect(node.x).toBeCloseTo(x + nodeX * zoom, 1);
            expect(node.y).toBeCloseTo(y + nodeY * zoom, 1);
            expect(node.width).toBeCloseTo(width * zoom, 1);
            expect(node.height).toBeCloseTo(height * zoom, 1);
          });

          expect(flow.edges).toHaveLength(edges);
          for (const ends of flow.edges) {
            expect(ends, 'the edge has no path').not.toBeNull();
            for (const distance of ends ?? []) expect(distance).toBeLessThan(0.5);
          }
        }
      });

      if (portals) {
        test(`${name}: the content of the portals is in its layer`, async ({ page }) => {
          await page.goto(base + name);
          for (const [layer, texts] of Object.entries(portals)) {
            const content = page.locator(`[wlportaloutlet="${layer}"] > *`);
            expect((await content.allTextContents()).map((text) => text.trim())).toEqual(texts);
            for (const one of await content.all()) await expect(one).toBeVisible();
          }
        });
      }

      test(`${name}: no id twice`, async ({ page }) => {
        await page.goto(base + name);
        const ids = await page.locator('[id]').evaluateAll((all) => all.map((element) => element.id));
        const twice = ids.filter((id, at) => ids.indexOf(id) !== at);
        expectFindings(twice, KNOWN[`ids of ${name}`] ?? []);
      });
    }

    for (const name of MEASURED_PAGES) {
      test(`${name}: nodes of an unknown size are there and hidden`, async ({ page }) => {
        await page.goto(base + name);
        const nodes = page.locator('.wl-node');
        expect(await nodes.count()).toBeGreaterThan(1);
        for (const node of await nodes.all()) await expect(node).toBeHidden();
      });
    }

    test('the added components are drawn', async ({ page }) => {
      await page.goto(`${base}components`);
      await expect(page.locator('.angular-flow__background')).toHaveCount(3);
      await expect(page.locator('.angular-flow__controls').getByRole('button')).toHaveCount(5 + 3);
      await expect(page.locator('.angular-flow__minimap')).toHaveCount(2);
      // Two nodes of the first map, and the two circles the page draws itself in the second.
      await expect(page.locator('rect.angular-flow__minimap-node')).toHaveCount(2);
      await expect(page.locator('.angular-flow__minimap circle')).toHaveCount(2);
      await expect(page.locator('.angular-flow__resize-control')).not.toHaveCount(0);
      await expect(page.locator('.angular-flow__panel', { hasText: /^Panel$/ })).toBeVisible();
      await expect(page.locator('.angular-flow')).toHaveClass(/\bdark\b/);
    });
  });
}
