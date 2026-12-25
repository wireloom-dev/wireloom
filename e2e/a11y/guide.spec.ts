// US-313-01, US-313-03: what is the task of the application, done by the two samples of the guide: the actions that
// need a pointer in the library have a button or a key, and a headless flow has what the kit would have added.
import { expect, test, type Page } from '@playwright/test';
import { open } from './flow';
import { focused } from './focus';
import { fixture } from './playwright.config';
import { own } from './pages';

const node = (page: Page, id: string) => page.locator(`.angular-flow__node[data-id="${id}"]`);
const button = (page: Page, name: string) => page.getByRole('button', { name });
const place = async (page: Page, id: string) => (await node(page, id).boundingBox())?.x ?? 0;

test.describe('the editor with the tasks of an application', () => {
  test.beforeEach(async ({ page }) => {
    await open(page, own.editor);
  });

  test('names the flow, and an edge after the labels of its nodes (G17)', async ({ page }) => {
    await expect(page.getByRole('application', { name: 'Order process' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'From Order to Payment' })).toBeAttached();
  });

  test('moves a node and the view with buttons (G22)', async ({ page }) => {
    await node(page, '1').click();
    const [first, second] = [await place(page, '1'), await place(page, '2')];
    await button(page, 'Move right').click();
    await expect.poll(() => place(page, '1')).toBeCloseTo(first + 20, 0);
    await button(page, 'Show what is right').click();
    await expect.poll(() => place(page, '2')).toBeCloseTo(second - 50, 0);
  });

  test('connects two nodes with the keyboard alone (G20)', async ({ page }) => {
    await expect(button(page, 'Connect the selected nodes')).toBeDisabled();
    await node(page, '2').focus();
    await page.keyboard.press('Enter');
    await node(page, '3').focus();
    await page.keyboard.press('Shift+Enter');
    await button(page, 'Connect the selected nodes').press('Enter');
    await expect(page.getByRole('group', { name: 'From Payment to Delivery' })).toBeAttached();
  });

  test('goes to the toolbar of the node with a key, and back (G16)', async ({ page }) => {
    await node(page, '2').focus();
    await page.keyboard.press('Enter');
    await expect(button(page, 'Rename Payment')).toBeVisible();
    await page.keyboard.press('Alt+F10');
    expect(await focused(page)).toBe('Rename Payment');
    await page.keyboard.press('Escape');
    expect(await focused(page)).toBe('node 2');
  });

  test('gives a handle a target of 24 by 24 pixels (G23)', async ({ page }) => {
    const handle = await node(page, '2').locator('.angular-flow__handle.target').boundingBox();
    if (!handle) throw new Error('The handle is not on the page.');
    const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
    for (const [dx, dy] of [
      [-11, -11],
      [11, 11],
    ] as const) {
      const hit = await page.evaluate(
        ([left, top]) => document.elementFromPoint(left, top)?.classList.contains('angular-flow__handle'),
        [x + dx, y + dy] as const,
      );
      expect(hit).toBe(true);
    }
  });
});

test('a headless flow has names, descriptions and announcements of its own', async ({ page }) => {
  await page.goto(`${fixture}/headless`);
  const flow = page.getByRole('application', { name: 'Tasks' });
  await expect(flow).toMatchAriaSnapshot(`
    - application "Tasks":
      - img:
        - group "From Design to Build"
      - group "Design"
      - group "Build"
  `);
  const design = page.getByRole('group', { name: 'Design', exact: true });
  await expect(design).toHaveAccessibleDescription(/Press enter or space to select a node/);
  await design.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  const spoken = page.locator('[aria-live]');
  await expect(spoken).toHaveText('Moved selected node right. New position, x: 105, y: 100');
  await page.keyboard.press('Backspace');
  await expect(spoken).toHaveText('Deleted nodes: 1, edges: 1');
});
