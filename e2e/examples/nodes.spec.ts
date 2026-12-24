import { type Locator, type Page } from '@playwright/test';
import { center, drag, edges, expect, handle, node, open, pages, test, viewport, type Point } from './support';

pages('nodes');

/** The size of a node in flow units, whatever the zoom. */
const size = (at: Locator): Promise<[number, number]> =>
  at.evaluate((element: HTMLElement) => [element.offsetWidth, element.offsetHeight]);

/** Where the line of the connection being made ends, in the window. */
const lineEnd = (page: Page): Promise<Point> =>
  page.locator('.angular-flow__connection path').evaluate((path: SVGPathElement) => {
    const end = path.getPointAtLength(path.getTotalLength());
    const matrix = path.getScreenCTM();
    if (!matrix) throw new Error('not drawn');
    return { x: matrix.a * end.x + matrix.e, y: matrix.d * end.y + matrix.f };
  });

test('drag-handle: the node is dragged by its grip only', async ({ page }) => {
  await open(page, 'drag-handle');
  const body = node(page, '2').getByText('Only draggable here');
  const before = await node(page, '2').getAttribute('style');
  const from = await center(body);
  await drag(page, from, { x: from.x + 60, y: from.y + 60 });
  expect(await node(page, '2').getAttribute('style')).toBe(before);
  const grip = await center(node(page, '2').locator('.grip'));
  await drag(page, grip, { x: grip.x + 80, y: grip.y + 40 });
  await expect(page.locator('.readout')).toHaveText('dropped node 2');
  const after = await center(node(page, '2').locator('.grip'));
  expect(after.x).toBeGreaterThan(grip.x + 60);
  expect(after.y).toBeGreaterThan(grip.y + 20);
});

test('drag-threshold: a drag starts after the threshold, of a node and of the pane', async ({ page }) => {
  await open(page, 'drag-threshold');
  await page.getByLabel('nodeDragThreshold').fill('40');
  const at = await center(node(page, '3'));
  await drag(page, at, { x: at.x + 25, y: at.y });
  expect((await center(node(page, '3'))).x).toBeCloseTo(at.x, 0);
  await expect(page.getByRole('listitem').first()).toContainText('node click: node 3');
  await drag(page, at, { x: at.x + 120, y: at.y });
  expect((await center(node(page, '3'))).x).toBeGreaterThan(at.x + 60);

  await page.getByLabel('paneDragThreshold').fill('40');
  await page.getByLabel('selectionOnDrag').uncheck();
  await page.getByLabel('panOnDrag').selectOption('true');
  const before = await viewport(page);
  await drag(page, { x: 1100, y: 600 }, { x: 1125, y: 600 });
  await expect(page.getByRole('listitem').first()).toContainText('pane click');
  expect(await viewport(page)).toBe(before);
  await drag(page, { x: 1100, y: 600 }, { x: 980, y: 600 });
  expect(await viewport(page)).not.toBe(before);
});

test('node-resizer: a resize stops at the limits', async ({ page }) => {
  await open(page, 'node-resizer');
  const resized = node(page, '1a');
  await resized.click();
  const control = resized.locator('.angular-flow__resize-control.handle.bottom.right');
  const from = await center(control);
  // Past the limits, and inside the window: Firefox gets nothing of a drag that leaves it.
  await drag(page, from, { x: from.x + 300, y: from.y + 250 });
  await expect.poll(() => size(resized)).toEqual([200, 200]);
  await drag(page, await center(control), { x: 5, y: 45 });
  await expect.poll(() => size(resized)).toEqual([100, 80]);
});

test('subflow: a child with extent parent stays in its parent', async ({ page }) => {
  await open(page, 'subflow');
  const [parent, child] = [node(page, '5'), node(page, '5a')];
  // Pulled far past one corner of its parent and then past the opposite one, the child ends in those corners.
  // Not as far as the edges of the window, where a drag pans the view.
  for (const [step, side] of [
    [150, 'far'],
    [-150, 'near'],
  ] as const) {
    const from = await center(child);
    await drag(page, from, { x: from.x + step, y: from.y + step });
    const [outer, inner] = [await parent.boundingBox(), await child.boundingBox()];
    if (!outer || !inner) throw new Error('not on the page');
    const x = side === 'far' ? outer.x + outer.width - inner.x - inner.width : inner.x - outer.x;
    const y = side === 'far' ? outer.y + outer.height - inner.y - inner.height : inner.y - outer.y;
    expect(Math.abs(x)).toBeLessThan(2);
    expect(Math.abs(y)).toBeLessThan(2);
  }
});

test('node-toolbar: the toolbar follows its node', async ({ page }) => {
  await open(page, 'node-toolbar');
  const owner = node(page, 'selected');
  const toolbar = page.locator('.angular-flow__node-toolbar[data-id="selected"]');
  await expect(toolbar).toHaveCount(0);
  await owner.click();
  await expect(toolbar).toBeVisible();
  const offset = async (): Promise<Point> => {
    const [bar, at] = [await center(toolbar), await center(owner)];
    // `|| 0`: not -0, which is not equal to 0 here.
    return { x: Math.round(bar.x - at.x) || 0, y: Math.round(bar.y - at.y) || 0 };
  };
  const [before, from] = [await offset(), await center(owner)];
  await drag(page, from, { x: from.x + 90, y: from.y + 60 });
  expect((await center(owner)).x).toBeGreaterThan(from.x + 60);
  await expect.poll(offset).toEqual(before);
});

test('moving-handles: the connection line ends at the moved handle', async ({ page }) => {
  await open(page, 'moving-handles');
  const target = node(page, '4').locator('.angular-flow__handle[data-handleid="a"]');
  const rest = await center(target);
  const from = await center(handle(node(page, 'input'), 'right'));
  await drag(page, from, { x: from.x + 40, y: from.y }, { hold: true });
  // The handles step aside, which takes a transition.
  await expect.poll(() => target.evaluate((element) => getComputedStyle(element).transform)).toContain('-20, 0)');
  const moved = await center(target);
  expect(moved.x).toBeLessThan(rest.x - 5);
  await page.mouse.move(moved.x, moved.y, { steps: 5 });
  // The line snaps to the centre of the handle, where the flow has measured it.
  await expect.poll(async () => Math.abs((await lineEnd(page)).x - moved.x)).toBeLessThan(2);
  expect(Math.abs((await lineEnd(page)).y - moved.y)).toBeLessThan(2);
  await page.mouse.up();
  await expect(edges(page)).toHaveCount(1);
});
