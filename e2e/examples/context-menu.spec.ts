import { center, expect, node, nodes, open, pages, painted, selected, test } from './support';

pages('context-menu');

const menu = (page: Parameters<typeof node>[0]) => page.getByRole('menu');

test('context-menu: a right click opens the menu of the node and selects nothing', async ({ page }) => {
  await open(page, 'context-menu');
  await node(page, 'build').click({ button: 'right' });
  await expect(menu(page)).toHaveAccessibleName('Step');
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
  await expect(selected(page)).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await expect(menu(page)).toHaveCount(0);
  await expect(nodes(page)).toHaveCount(4);
});

for (const key of ['Shift+F10', 'ContextMenu']) {
  test(`context-menu: ${key} opens the menu of the focused node and edge, worked with the keys`, async ({ page }) => {
    await open(page, 'context-menu');
    await node(page, 'plan').focus();
    await page.keyboard.press(key);
    await expect(menu(page)).toHaveAccessibleName('Step');
    await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
    await page.keyboard.press('z');
    await expect(page.getByRole('menuitem', { name: 'Zoom to' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    await expect(node(page, 'plan')).toBeFocused();

    const edge = page.locator('.angular-flow__edge[data-id="plan-build"]');
    await edge.focus();
    await page.keyboard.press(key);
    await expect(menu(page)).toHaveAccessibleName('Connection');
    await page.keyboard.press('Enter');
    await expect(edge).toHaveCount(0);
    // The element it was opened from is gone.
    await expect(page.locator('wire-loom')).toBeFocused();
  });
}

test('context-menu: a key bound to a command is shown, and runs it on the selection', async ({ page }) => {
  await open(page, 'context-menu');
  await node(page, 'plan').click();
  await page.keyboard.press('d');
  await expect(nodes(page)).toHaveCount(4);
  await node(page, 'ship').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toHaveAttribute('aria-keyshortcuts', 'D');
});

test('context-menu: the menu is above the minimap and inside the flow, in the corner', async ({ page }) => {
  await open(page, 'context-menu');
  const flow = await page.locator('wire-loom').boundingBox();
  if (!flow) throw new Error('no flow');
  await page.mouse.click(flow.x + flow.width - 20, flow.y + flow.height - 20, { button: 'right' });
  // The minimap is there, and a right click on it is not one on the pane.
  await expect(menu(page)).toHaveCount(0);
  await page.mouse.click(flow.x + flow.width - 250, flow.y + flow.height - 20, { button: 'right' });
  await expect(menu(page)).toHaveAccessibleName('Canvas');
  const box = await menu(page).boundingBox();
  if (!box) throw new Error('no menu');
  expect(box.x + box.width).toBeLessThanOrEqual(flow.x + flow.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(flow.y + flow.height + 0.5);
  const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[role="menu"]') !== null, [
    box.x + box.width - 3,
    box.y + 3,
  ] as const);
  expect(top).toBe(true);
  await page.mouse.click(flow.x + 10, flow.y + 10);
  await expect(menu(page)).toHaveCount(0);
});

/*
 * A long press reaches a page as `contextmenu` while the finger is down. No desktop Chromium makes that event
 * out of emulated touches, so the finger is real input here and the event is sent by the test. The press ends
 * without a tap, as one that was held does.
 */
test.describe('touch', () => {
  test.use({ hasTouch: true });

  for (const target of ['node', 'pane'] as const) {
    test(`context-menu: a long press on a ${target} opens its menu`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'the touch events are sent through the DevTools protocol');
      await open(page, 'context-menu');
      const flow = await page.locator('wire-loom').boundingBox();
      if (!flow) throw new Error('no flow');
      const at = target === 'node' ? await center(node(page, 'build')) : { x: flow.x + 500, y: flow.y + 60 };
      const session = await page.context().newCDPSession(page);
      const before = await node(page, 'build').boundingBox();
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
      await page.evaluate(({ x, y }) => {
        const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerType: 'touch' };
        document.elementFromPoint(x, y)?.dispatchEvent(new PointerEvent('contextmenu', init));
      }, at);
      await expect(menu(page)).toHaveAccessibleName(target === 'node' ? 'Step' : 'Canvas');
      await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await painted(page);
      await expect(menu(page)).toBeVisible();
      // The press dragged nothing, and the flow goes on working after it.
      expect(await node(page, 'build').boundingBox()).toEqual(before);
      await page.getByRole('menuitem').first().tap();
      await expect(menu(page)).toHaveCount(0);
    });
  }
});
