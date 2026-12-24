import { expect, test } from './declarative-page';

test.describe('nodes and edges of a template', () => {
  test('are on the page, and the edges end at the handles', async ({ flow }) => {
    await flow.open('basic');
    await expect(flow.nodes()).toHaveCount(3);
    const [water, tea, cup] = [flow.node('Boil water'), flow.node('Add tea'), flow.node('Fill a cup')];
    const [first, second] = [flow.edges().nth(0), flow.edges().nth(1)];
    await flow.expectBetween(first, flow.handle(water, 'right'), flow.handle(tea, 'left'));
    await flow.expectBetween(second, flow.handle(tea, 'right'), flow.handle(cup, 'left'));
  });

  test('drag: the application has the new position, and the edges follow', async ({ flow, page }) => {
    await flow.open('basic');
    const water = flow.node('Boil water');
    const before = await flow.center(water);
    await expect(page.locator('output')).toHaveText('0,0');
    await flow.dragBy(water, 40, 120);
    await expect(page.locator('output')).not.toHaveText('0,0');
    await flow.settled(water);
    const after = await flow.center(water);
    // Without the first of the eight steps, with which a press becomes a drag.
    expect(after.x - before.x).toBeCloseTo((40 * 7) / 8, 0);
    expect(after.y - before.y).toBeCloseTo((120 * 7) / 8, 0);
    await flow.expectBetween(
      flow.edges().first(),
      flow.handle(water, 'right'),
      flow.handle(flow.node('Add tea'), 'left'),
    );
  });

  test('select: with a click, with the modifier, and off again on the pane', async ({ flow, page }) => {
    await flow.open('list');
    const chosen = page.locator('.tools output');
    await flow.node('Plan').click();
    await expect(chosen).toHaveText('3 tasks, 1 selected');
    await flow.node('Build').click();
    await expect(flow.node('Build')).toHaveClass(/\bselected\b/);
    await expect(flow.node('Plan')).not.toHaveClass(/\bselected\b/);
    // The flow asks the browser whether this is a Mac, and WebKit here always says so.
    const isMac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
    await flow.node('Test').click({ modifiers: [isMac ? 'Meta' : 'Control'] });
    await expect(chosen).toHaveText('3 tasks, 2 selected');
    const pane = await page.locator('.wl-pane').boundingBox();
    await page.mouse.click((pane?.x ?? 0) + 20, (pane?.y ?? 0) + (pane?.height ?? 0) - 20);
    await expect(chosen).toHaveText('3 tasks, 0 selected');
  });

  test('fit view: everything is visible again', async ({ flow, page }) => {
    await flow.open('basic');
    const pane = await page.locator('.wl-pane').boundingBox();
    const corner = { x: (pane?.x ?? 0) + 30, y: (pane?.y ?? 0) + (pane?.height ?? 0) - 30 };
    await flow.drag(corner, { x: corner.x + 900, y: corner.y - 500 });
    await expect(flow.node('Fill a cup')).not.toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Fit view' }).click();
    for (const node of await flow.nodes().all()) await expect(node).toBeInViewport({ ratio: 1 });
  });
});

test.describe('the keyboard', () => {
  test('reaches a node, selects it, moves it and lets it go', async ({ flow, page }) => {
    await flow.open('basic');
    const water = flow.node('Boil water');
    await page.getByRole('link', { name: 'Wireloom examples' }).focus();
    // The choice of an example, the two edges, and then the first node.
    for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
    await expect(water).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(water).toHaveClass(/\bselected\b/);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(page.locator('output')).toHaveText('5,20');
    await page.keyboard.press('Escape');
    await expect(water).not.toHaveClass(/\bselected\b/);
  });

  test('deletes what is selected, with its edges', async ({ flow, page }) => {
    await flow.open('list');
    await expect(flow.edges()).toHaveCount(1);
    await flow.node('Plan').click();
    await page.keyboard.press('Backspace');
    await expect(flow.nodes()).toHaveText(['Build', 'Test']);
    await expect(flow.edges()).toHaveCount(0);
  });

  test('deletes nothing when the guard says no', async ({ flow, page }) => {
    await flow.open('list');
    await page.getByLabel('Keep everything').check();
    await flow.node('Plan').click();
    await page.keyboard.press('Backspace');
    // A key later the first one has been dealt with.
    await page.keyboard.press('ArrowRight');
    await expect(flow.nodes()).toHaveCount(3);
    await page.getByLabel('Keep everything').uncheck();
    await flow.node('Test').click();
    await page.keyboard.press('Backspace');
    await expect(flow.nodes()).toHaveText(['Plan', 'Build']);
  });
});

test.describe('connections', () => {
  test('connect: the application adds the edge', async ({ flow }) => {
    await flow.open('list');
    const [plan, last] = [flow.handle(flow.node('Plan'), 'bottom'), flow.handle(flow.node('Test'), 'top')];
    await flow.drag(plan, last);
    await expect(flow.edges()).toHaveCount(2);
    await flow.expectBetween(flow.edges().nth(1), plan, last);
  });

  test('a connection that ends nowhere adds nothing', async ({ flow, page }) => {
    await flow.open('list');
    const start = await flow.center(flow.handle(flow.node('Test'), 'bottom'));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 150, start.y + 60, { steps: 5 });
    await expect(page.locator('.wl-connection-line path')).toHaveAttribute('d', /^M/);
    await page.mouse.up();
    await expect(page.locator('.wl-connection-line path')).toHaveAttribute('d', '');
    await expect(flow.edges()).toHaveCount(1);
  });

  test('reconnect: the edge follows when the application has changed it', async ({ flow, page }) => {
    await flow.open('custom-edge');
    const road = flow.edges().first();
    const [from, to] = [flow.handle(flow.node('Ahlen'), 'right'), flow.handle(flow.node('Celle'), 'left')];
    await flow.expectBetween(road, from, flow.handle(flow.node('Beckum'), 'left'));
    await flow.drag(page.locator('.wl-reconnect-anchor').nth(1), to);
    await flow.expectBetween(road, from, to);
    await expect(flow.edges()).toHaveCount(1);
  });
});
