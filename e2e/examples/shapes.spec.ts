import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { drag, expect, handle, node, open, pages, selected, test, viewport } from './support';

pages('shapes');

const name = 'shapes-flowchart';
const button = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const field = (page: Page, id: string) => node(page, id).locator('textarea');
const label = (page: Page, id: string) => node(page, id).locator('.wl-shape-label');
const place = (page: Page, id: string) =>
  node(page, id).evaluate((element) => (element as HTMLElement).style.transform);

/** How far the middle of a handle is from the outline of its shape, in pixels of the node. */
const fromOutline = (page: Page, id: string) =>
  node(page, id).evaluate((element) => {
    const path = element.querySelector<SVGPathElement>('.wl-shape-outline');
    if (!path) throw new Error('no outline');
    const box = element.getBoundingClientRect();
    const zoom = box.width / (element as HTMLElement).offsetWidth;
    const length = path.getTotalLength();
    const points = Array.from({ length: 2000 }, (_, index) => path.getPointAtLength((length * index) / 2000));
    return Math.max(
      ...[...element.querySelectorAll('.angular-flow__handle')].map((each) => {
        const at = each.getBoundingClientRect();
        const x = (at.x + at.width / 2 - box.x) / zoom;
        const y = (at.y + at.height / 2 - box.y) / zoom;
        return Math.min(...points.map((point) => Math.hypot(point.x - x, point.y - y)));
      }),
    );
  });

test('the handles are on the outlines, also after a resize, and the edges follow', async ({ page }) => {
  await open(page, name);
  for (const id of ['input', 'check', 'store', 'prepare', 'warn', 'end', 'order', 'start']) {
    expect(await fromOutline(page, id), id).toBeLessThan(1.5);
  }
  await node(page, 'input').click();
  const corner = node(page, 'input').locator('.angular-flow__resize-control.handle.bottom.right');
  const at = await corner.boundingBox();
  if (!at) throw new Error('no resizer');
  const edge = page.locator('.angular-flow__edge[data-id="input-store"] .angular-flow__edge-path');
  const before = await edge.getAttribute('d');
  const from = { x: at.x + at.width / 2, y: at.y + at.height / 2 };
  await drag(page, from, { x: from.x + 60, y: from.y + 30 });
  await expect.poll(() => edge.getAttribute('d')).not.toBe(before);
  await expect.poll(() => fromOutline(page, 'input')).toBeLessThan(1.5);
});

test('text is edited in place: dragging selects it, keys stay in the field, and one undo takes it back', async ({
  page,
}) => {
  await open(page, name);
  const before = await viewport(page);
  const where = await place(page, 'pack');
  await label(page, 'pack').dblclick();
  await expect(field(page, 'pack')).toBeFocused();
  expect(await viewport(page)).toBe(before);
  await page.keyboard.type('Wrap it with care');
  // The whole of the old text was selected, so typing replaced it.
  await expect(field(page, 'pack')).toHaveValue('Wrap it with care');

  const box = await field(page, 'pack').boundingBox();
  if (!box) throw new Error('no field');
  await field(page, 'pack').evaluate((element) => {
    (element as HTMLTextAreaElement).setSelectionRange(0, 0);
  });
  // From corner to corner: how many lines the text has, and so where they are, depends on the fonts of the system.
  await drag(page, { x: box.x + 2, y: box.y + 2 }, { x: box.x + box.width - 2, y: box.y + box.height - 2 });
  await expect
    .poll(() =>
      field(page, 'pack').evaluate((element) => {
        const { selectionStart, selectionEnd } = element as HTMLTextAreaElement;
        return selectionEnd - selectionStart;
      }),
    )
    .toBeGreaterThan(3);
  expect(await place(page, 'pack')).toBe(where);
  expect(await viewport(page)).toBe(before);

  // Keys that would delete, move or undo are the field's.
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('ArrowLeft');
  await expect(node(page, 'pack')).toHaveCount(1);
  expect(await place(page, 'pack')).toBe(where);

  // A click elsewhere keeps the text.
  await page.locator('.angular-flow__pane').click({ position: { x: 10, y: 300 } });
  await expect(field(page, 'pack')).toHaveCount(0);
  await expect(label(page, 'pack')).toHaveText('Wrap it with car');
  await button(page, 'undo').click();
  await expect(label(page, 'pack')).toHaveText('Pack');
  await expect(button(page, 'undo')).toBeDisabled();
});

test('the keyboard opens, keeps and gives up an edit, and a locked flow opens none', async ({ page }) => {
  await open(page, name);
  await node(page, 'check').focus();
  await page.keyboard.press('F2');
  await expect(field(page, 'check')).toBeFocused();
  await page.keyboard.type('Enough?');
  await page.keyboard.press('Escape');
  await expect(label(page, 'check')).toHaveText('In stock?');
  await expect(node(page, 'check')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(field(page, 'check')).toBeFocused();
  await page.keyboard.type('Enough');
  await page.keyboard.press('Enter');
  await page.keyboard.type('of it?');
  await page.keyboard.press('Control+Enter');
  await expect(label(page, 'check')).toHaveText('Enough\nof it?', { useInnerText: true });
  await expect(node(page, 'check')).toBeFocused();
  // Space still selects.
  await page.keyboard.press('Space');
  await expect(selected(page)).toHaveCount(1);
  await expect(node(page, 'check').locator('.angular-flow__resize-control')).toHaveCount(8);

  await button(page, 'locked').click();
  await expect(node(page, 'check').locator('.angular-flow__resize-control')).toHaveCount(0);
  await label(page, 'note').dblclick();
  await node(page, 'note').focus();
  await page.keyboard.press('F2');
  await expect(field(page, 'note')).toHaveCount(0);
  await expect(handle(node(page, 'check'), 'top')).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe finds nothing in the shapes and in the open field, ${scheme}`, async ({ page }) => {
    await open(page, name);
    if (scheme === 'dark') await button(page, 'dark').click();
    const scan = async () => {
      const found = await new AxeBuilder({ page }).include('.angular-flow__nodes').analyze();
      return found.violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => String(target)).join()}`);
    };
    expect(await scan()).toEqual([]);
    await label(page, 'note').dblclick();
    await expect(field(page, 'note')).toBeFocused();
    expect(await scan()).toEqual([]);
  });
}
