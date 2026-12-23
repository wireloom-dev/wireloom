// Ported from xyflow tests/playwright/e2e/nodes.spec.ts at 510a0c4 (MIT, webkid GmbH), same titles.
import { expect, test, type Page } from '@playwright/test';
import { FRAMEWORK, getTransform } from './utils';

const node = (page: Page, id: string) => page.locator(`.${FRAMEWORK}-flow__node[data-id="${id}"]`);
const transformOf = (page: Page, id: string) => node(page, id).evaluate((el) => el.style.transform);

/** Shift-drags a marquee around the first three nodes. */
async function marquee(page: Page) {
  const nodes = page.locator(`.${FRAMEWORK}-flow__node`);
  for (const i of [0, 1, 2]) await expect(nodes.nth(i)).toHaveCSS('visibility', 'visible');
  const box = (await nodes.first().boundingBox())!;
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x - 150, box.y - 25);
  await page.mouse.down();
  await page.mouse.move(box.x + 275, box.y + 200);
  await expect(page.locator(`.${FRAMEWORK}-flow__selection`)).toBeInViewport();
  await page.mouse.up();
  await page.keyboard.up('Shift');
  return { nodes, box };
}

test.describe('Nodes', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/generic/nodes/general');
  });

  test.describe('selection', () => {
    test('selecting a node by click', async ({ page }) => {
      const locator = page.locator(`.${FRAMEWORK}-flow__node`).first();
      await locator.click();
      await expect(locator).toHaveClass(/selected/);
    });

    test('selecting multiple nodes with shift drag', async ({ page }) => {
      const { nodes } = await marquee(page);
      for (const i of [0, 1, 2]) await expect(nodes.nth(i)).toHaveClass(/selected/);
      await expect(page.locator(`.${FRAMEWORK}-flow__nodesselection-rect`)).toBeInViewport();
    });

    test('panning from a multi-selection rectangle with the middle mouse button', async ({ page }) => {
      await marquee(page);
      const selection = page.locator(`.${FRAMEWORK}-flow__nodesselection-rect`);
      const viewport = page.locator(`.${FRAMEWORK}-flow__viewport`);
      await expect(selection).toBeInViewport();
      const box = (await selection.boundingBox())!;
      const before = await getTransform(viewport);
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(x + 100, y + 100);
      await page.mouse.up({ button: 'middle' });
      const after = await getTransform(viewport);
      expect(after.translateX).not.toBe(before.translateX);
      expect(after.translateY).not.toBe(before.translateY);
    });

    test('selectable=false prevents selection', async ({ page }) => {
      await expect(page.locator(`.${FRAMEWORK}-flow__node`).first()).toHaveCSS('visibility', 'visible');
      await node(page, 'notSelectable').click();
      await expect(node(page, 'notSelectable')).not.toHaveClass(/selected/);
    });
  });

  test.describe('dragging', () => {
    test('dragging a node', async ({ page }) => {
      await expect(node(page, 'Node-1')).toHaveCSS('visibility', 'visible');
      const before = await transformOf(page, 'Node-1');
      await node(page, 'Node-1').hover();
      await page.mouse.down();
      await page.mouse.move(500, 500);
      await page.mouse.up();
      expect(before).not.toMatch(await transformOf(page, 'Node-1'));
    });

    test('stops auto-panning when the dragged node is deleted', async ({ page }) => {
      await page.goto('/tests/generic/nodes/auto-pan');
      const viewport = page.locator(`.${FRAMEWORK}-flow__viewport`);
      await expect(node(page, 'dragged')).toHaveCSS('visibility', 'visible');
      await node(page, 'dragged').click();
      await expect(node(page, 'dragged')).toHaveClass(/selected/);
      const initial = await viewport.evaluate((el) => el.style.transform);
      const bounds = (await page.locator(`.${FRAMEWORK}-flow__pane`).boundingBox())!;
      const edgeX = bounds.x + bounds.width - 4;
      const middleY = bounds.y + bounds.height / 2;
      await node(page, 'dragged').hover();
      await page.mouse.down();
      await page.mouse.move(edgeX, middleY, { steps: 4 });
      await expect.poll(() => viewport.evaluate((el) => el.style.transform)).not.toBe(initial);
      await page.keyboard.press('Backspace');
      await expect(node(page, 'dragged')).toHaveCount(0);

      const expectStationaryViewport = async () => {
        const transforms = await viewport.evaluate(async (el) => {
          const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
          await nextFrame();
          const before = el.style.transform;
          for (let frame = 0; frame < 8; frame++) await nextFrame();
          return { before, after: el.style.transform };
        });
        expect(transforms.after).toBe(transforms.before);
      };
      await expectStationaryViewport();
      await page.mouse.move(edgeX, middleY + 1);
      await page.mouse.up();
      await expectStationaryViewport();
    });

    test('dragging one node of a selection moves the whole selection', async ({ page }) => {
      const { nodes, box } = await marquee(page);
      await expect(nodes.first()).toHaveClass(/selected/);
      await expect(nodes.nth(1)).toHaveClass(/selected/);
      const transforms = () => nodes.evaluateAll((all) => all.map((el) => (el as HTMLElement).style.transform));
      const before = await transforms();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 60, { steps: 5 });
      await page.mouse.up();
      const after = await transforms();
      expect(before.filter((t, i) => t !== after[i]).length).toBeGreaterThan(1);
    });

    test.describe('touch', () => {
      test.use({ hasTouch: true });

      test('dragging a node with a touch gesture', async ({ page, context, browserName }) => {
        test.skip(browserName !== 'chromium', 'touch gestures are dispatched through CDP');
        await expect(node(page, 'Node-1')).toHaveCSS('visibility', 'visible');
        const before = await transformOf(page, 'Node-1');
        const box = (await node(page, 'Node-1').boundingBox())!;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const cdp = await context.newCDPSession(page);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', px: number, py: number) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py, id: 1, radiusX: 10, radiusY: 10, force: 1 }],
          });
        await touch('touchStart', x, y);
        for (let step = 1; step <= 6; step++) await touch('touchMove', x + step * 12, y + step * 8);
        await touch('touchEnd', x + 72, y + 48);
        expect(before).not.toMatch(await transformOf(page, 'Node-1'));
      });
    });

    test('draggable=false prevents dragging', async ({ page }) => {
      await expect(node(page, 'notDraggable')).toHaveCSS('visibility', 'visible');
      const before = await transformOf(page, 'notDraggable');
      await node(page, 'notDraggable').hover();
      await page.mouse.down();
      await page.mouse.move(500, 500);
      await page.mouse.up();
      expect(before).toMatch(await transformOf(page, 'notDraggable'));
    });

    test('custom drag handle works', async ({ page }) => {
      await expect(node(page, 'drag-handle')).toHaveCSS('visibility', 'visible');
      const before = await transformOf(page, 'drag-handle');
      const box = (await node(page, 'drag-handle').boundingBox())!;
      await page.mouse.move(box.x + 10, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(500, 500);
      await page.mouse.up();
      expect(before).toMatch(await transformOf(page, 'drag-handle'));
      await page.locator('.custom-drag-handle').hover();
      await page.mouse.down();
      await page.mouse.move(500, 500);
      await page.mouse.up();
      expect(before).not.toMatch(await transformOf(page, 'drag-handle'));
    });
  });

  // Not required by the brief; they exercise the connect gesture.
  test.describe('connecting', () => {
    const handle = (page: Page, id: string) => page.locator(`.${FRAMEWORK}-flow__handle[data-nodeid="${id}"]`);
    const line = (page: Page) => page.locator(`.${FRAMEWORK}-flow__connectionline`);
    const edges = (page: Page) => page.locator(`.${FRAMEWORK}-flow__edge`);

    test('connecting two nodes', async ({ page }) => {
      await expect(edges(page)).toHaveCount(2);
      await handle(page, 'Node-1').hover();
      await page.mouse.down();
      await handle(page, 'Node-4').hover();
      await expect(line(page)).toBeInViewport();
      await page.mouse.up();
      await expect(line(page)).not.toBeInViewport();
      await expect(page.locator('[data-id="xy-edge__Node-1-Node-4"]')).toBeInViewport();
      await expect(edges(page)).toHaveCount(3);
    });

    for (const [title, from, to] of [
      ['connecting two output handles does not work', 'Node-2', 'Node-4'],
      ['connectable=false prevents connections', 'Node-1', 'notConnectable'],
    ] as const) {
      test(title, async ({ page }) => {
        await expect(edges(page)).toHaveCount(2);
        const box = (await handle(page, to).boundingBox())!;
        await handle(page, from).hover();
        await page.mouse.down();
        await page.mouse.move(box.x + 2, box.y + 2);
        await page.mouse.up();
        await expect(edges(page)).toHaveCount(2);
      });
    }
  });

  test('deleting a node and its edges', async ({ page }) => {
    await node(page, 'Node-1').click();
    await page.keyboard.press('d');
    await expect(node(page, 'Node-1')).not.toBeAttached();
    await expect(page.locator(`.${FRAMEWORK}-flow__edge`)).toHaveCount(0);
  });
});
