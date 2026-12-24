import type { Locator, Page } from '@playwright/test';
import { center, drag, expect, handle, node, open, pages, test, viewport, type Point } from './support';

pages('editable-edges');

const name = 'editable-edges-points';
const line = (page: Page, id: string) => page.locator(`.angular-flow__edge[data-id="${id}"]`);
const path = (page: Page, id: string) => line(page, id).locator('.angular-flow__edge-path').getAttribute('d');
const control = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const points = (page: Page) => page.locator('.wl-edge-point-point');
const total = (page: Page) => page.locator('output');

/** The place on the screen where a part of the line of an edge is drawn. */
const onLine = (page: Page, id: string, part: number): Promise<Point> =>
  line(page, id)
    .locator('.angular-flow__edge-path')
    .evaluate((element, fraction) => {
      const drawn = element as SVGPathElement;
      const { x, y } = drawn
        .getPointAtLength(drawn.getTotalLength() * fraction)
        .matrixTransform(drawn.getScreenCTM() ?? undefined);
      return { x, y };
    }, part);

/** By how much a control is away from where it was. */
async function away(from: Point, at: Locator): Promise<Point> {
  const { x, y } = await center(at);
  return { x: Math.round(x - from.x), y: Math.round(y - from.y) };
}

test('a point is added, moved and removed with the pointer, and each is undone', async ({ page }) => {
  await open(page, name);
  const view = await viewport(page);
  const before = await path(page, 'catmull-rom');
  await expect(points(page)).toHaveCount(2);

  const first = control(page, 'Control point 1 of 2');
  const from = await center(first);
  await drag(page, from, { x: from.x + 60, y: from.y - 20 });
  await expect.poll(() => away(from, first)).toEqual({ x: 60, y: -20 });
  expect(await path(page, 'catmull-rom')).not.toBe(before);
  // The canvas and the nodes have stayed.
  expect(await viewport(page)).toBe(view);

  // From between two points: the button that is held adds a point and moves it on.
  const between = await center(control(page, 'Add control point 2'));
  await drag(page, between, { x: between.x + 50, y: between.y + 10 });
  await expect(points(page)).toHaveCount(3);
  await expect.poll(() => away(between, control(page, 'Control point 2 of 3'))).toEqual({ x: 50, y: 10 });

  await control(page, 'Control point 3 of 3').dblclick();
  await expect(points(page)).toHaveCount(2);

  const undo = control(page, 'Undo');
  await undo.click();
  await expect(points(page)).toHaveCount(3);
  await undo.click();
  await expect(points(page)).toHaveCount(2);
  await undo.click();
  await expect.poll(() => path(page, 'catmull-rom')).toBe(before);
  await expect(undo).toBeDisabled();
});

test('a click and a double click on the line add a point, and a drag that is given up leaves none', async ({
  page,
}) => {
  await open(page, name);
  await expect(total(page)).toHaveText('5 points');
  const place = await onLine(page, 'bezier', 0.25);
  await page.mouse.click(place.x, place.y);
  await expect(points(page)).toHaveCount(0);
  await control(page, 'Add control point 1').click();
  await expect(points(page)).toHaveCount(1);
  await expect(total(page)).toHaveText('6 points');

  // Two quick clicks between two points make one, and do not remove it again.
  await control(page, 'Add control point 2').dblclick();
  await expect(points(page)).toHaveCount(2);

  const from = await center(control(page, 'Add control point 1'));
  await drag(page, from, { x: from.x + 80, y: from.y }, { hold: true });
  await expect(points(page)).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(points(page)).toHaveCount(2);
  await page.mouse.up();
  await expect(points(page)).toHaveCount(2);

  const view = await viewport(page);
  const { x, y } = await onLine(page, 'linear', 0.8);
  await page.mouse.dblclick(x, y);
  await expect(total(page)).toHaveText('8 points');
  expect(await viewport(page)).toBe(view);
});

test('the keyboard adds, moves and removes points', async ({ page }) => {
  await open(page, name);
  await line(page, 'bezier').focus();
  await page.keyboard.press('F2');
  await expect(control(page, 'Add control point 1')).toBeFocused();
  await page.keyboard.press('Enter');
  const only = control(page, 'Control point 1 of 1');
  await expect(only).toBeFocused();
  const from = await center(only);
  for (let step = 0; step < 4; step++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(async () => (await away(from, only)).x).toBeLessThan(-5);
  await expect(page.locator('[aria-live]').filter({ hasText: 'Moved control point 1' })).toHaveCount(1);

  await page.keyboard.press('Delete');
  await expect(control(page, 'Add control point 1')).toBeFocused();
  // The edge itself is safe from the same key.
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  await expect(line(page, 'bezier')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(line(page, 'bezier')).toBeFocused();

  // An edge that may not be edited has no controls to go to.
  await line(page, 'fixed').focus();
  await page.keyboard.press('F2');
  await expect(line(page, 'fixed')).toBeFocused();
});

test('the points move along with the nodes, and stay with an edge that gets another end', async ({ page }) => {
  await open(page, name);
  const [first, second] = [control(page, 'Control point 1 of 2'), control(page, 'Control point 2 of 2')];
  const [one, two] = [await center(first), await center(second)];
  const at = await center(node(page, '1'));
  await drag(page, at, { x: at.x + 20, y: at.y - 40 });
  // The drag selects the node, so the edge is selected again to see its points.
  await line(page, 'catmull-rom').focus();
  await page.keyboard.press('Enter');
  const moved = await away(one, first);
  expect(moved.y).toBeLessThan(-30);
  expect(await away(two, second)).toEqual({ x: 0, y: 0 });

  await control(page, 'Undo').click();
  await expect.poll(() => away(one, first)).toEqual({ x: 0, y: 0 });

  const end = await center(handle(node(page, '4'), 'top'));
  const other = await center(handle(node(page, '5'), 'top'));
  const anchor = line(page, 'catmull-rom').locator('.angular-flow__edgeupdater-target');
  await expect(anchor).toHaveCount(1);
  await drag(page, { x: end.x, y: end.y - 8 }, other);
  const made = page.locator('.angular-flow__edge-editable-catmull-rom');
  await expect(made).toHaveCount(1);
  await expect.poll(async () => made.getAttribute('aria-label')).toContain('to 5');
  await expect(total(page)).toHaveText('5 points');
  await made.focus();
  await page.keyboard.press('F2');
  const shift = await away(two, second);
  expect(shift.x).toBeCloseTo(other.x - end.x, -1);
  expect(await away(one, first)).toEqual({ x: 0, y: 0 });
});

test('a finger finds controls of 44 pixels', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName === 'firefox', 'Playwright has no touch emulation for Firefox.');
  const context = await browser.newContext({ hasTouch: true, isMobile: true, ...(baseURL && { baseURL }) });
  const page = await context.newPage();
  await open(page, name);
  const first = control(page, 'Control point 1 of 2');
  await expect.poll(async () => Math.round((await first.boundingBox())?.width ?? 0)).toBe(44);
  await control(page, 'Add control point 2').tap();
  await expect(points(page)).toHaveCount(3);
  await context.close();
});
