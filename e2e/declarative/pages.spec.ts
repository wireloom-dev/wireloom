import { expect, test } from './declarative-page';

test('a component is a node, and its parts know it', async ({ flow, page }) => {
  await flow.open('components');
  const paint = page.locator('app-color-card#paint, app-color-card').filter({ hasText: 'Paint' });
  await expect(paint).toHaveClass(/\bwl-node\b/);
  await expect(paint.locator('app-place')).toHaveText('paint is at 0, 0');
  await flow.dragBy(paint.locator('app-place'), 30, 60);
  await expect(paint.locator('app-place')).not.toHaveText('paint is at 0, 0');
  await expect(page.getByText('The paint is selected.')).toBeVisible();
  const wall = page.locator('app-color-card').filter({ hasText: 'Wall' });
  await flow.expectBetween(flow.edges().first(), flow.handle(paint, 'right'), flow.handle(wall, 'left'));
});

test('a custom edge is drawn from its path, with a label in HTML', async ({ flow, page }) => {
  await flow.open('custom-edge');
  const [asphalt, line] = [page.locator('.asphalt'), page.locator('.line')];
  const curve = await asphalt.getAttribute('d');
  expect(curve).toMatch(/^M[^C]+C/);
  expect(await line.getAttribute('d')).toBe(curve);
  await expect(page.locator('.sign')).toHaveText('A1');
  const before = await flow.center(page.locator('.sign'));
  await flow.dragBy(flow.node('Beckum'), 0, 80);
  await expect.poll(async () => (await flow.center(page.locator('.sign'))).y).toBeGreaterThan(before.y + 20);
  await page.getByLabel('Shape').selectOption('straight');
  await expect(asphalt).toHaveAttribute('d', /^M [\d.,-]+L [\d.,-]+$/);
});

test('a child moves with its parent and stays inside', async ({ flow, page }) => {
  await flow.open('subflows');
  const [company, shop, stock] = [flow.node(/^\s*Company/), flow.node(/^\s*Shop/), flow.node(/^\s*Stock/)];
  const before = [await flow.center(shop), await flow.center(stock)];
  const parent = await flow.center(company);
  const corner = await company.boundingBox();
  await flow.drag(
    { x: (corner?.x ?? 0) + 100, y: (corner?.y ?? 0) + 12 },
    { x: (corner?.x ?? 0) + 140, y: (corner?.y ?? 0) + 72 },
  );
  await flow.settled(shop);
  const moved = await flow.center(company);
  expect(moved.y - parent.y).toBeGreaterThan(40);
  const after = [await flow.center(shop), await flow.center(stock)];
  after.forEach(({ x, y }, index) => {
    expect(x - (before[index]?.x ?? 0)).toBeCloseTo(moved.x - parent.x, 0);
    expect(y - (before[index]?.y ?? 0)).toBeCloseTo(moved.y - parent.y, 0);
  });
  // The application still has the place in the parent.
  await expect(page.locator('output')).toHaveText('30,60');
  await flow.dragBy(shop, -300, 0);
  await expect(page.locator('output')).toHaveText(/^0,/);
});

test('an edge between two children is seen over their parent', async ({ flow, page }) => {
  await flow.open('subflows');
  const [from, to] = [
    await flow.center(flow.handle(flow.node(/^\s*Shop/), 'right')),
    await flow.center(flow.handle(flow.node(/^\s*Stock/), 'left')),
  ];
  await page.mouse.click((from.x + to.x) / 2, (from.y + to.y) / 2);
  await expect(flow.edges().nth(1)).toHaveClass(/\bselected\b/);
});

test('a resize writes the size of the parent to the application', async ({ flow, page }) => {
  await flow.open('subflows');
  const company = flow.node(/^\s*Company/);
  const before = await company.boundingBox();
  await flow.dragBy(page.locator('.wl-resize-control'), 60, 40);
  await expect.poll(async () => (await company.boundingBox())?.width).toBeGreaterThan((before?.width ?? 0) + 40);
  await expect.poll(async () => (await company.boundingBox())?.height).toBeGreaterThan((before?.height ?? 0) + 20);
});

test('a list: an added item is a node, and the order is the one of the list', async ({ flow, page }) => {
  await flow.open('list');
  await page.getByRole('button', { name: 'Add a task' }).click();
  await expect(flow.nodes()).toHaveText(['Plan', 'Build', 'Test', 'Task 1']);
  await page.getByRole('button', { name: 'Reverse the order' }).click();
  await expect(flow.nodes()).toHaveText(['Task 1', 'Test', 'Build', 'Plan']);
  const added = flow.node('Task 1');
  await expect(added).toBeVisible();
  const before = await flow.center(added);
  await flow.dragBy(added, 40, 30);
  await flow.settled(added);
  expect((await flow.center(added)).x - before.x).toBeGreaterThan(25);
});

test.describe('both modes in one flow', () => {
  test.use({ expected: [/defined by two sources/] });

  test('one box selects nodes of both, and one drag moves both', async ({ flow, page }) => {
    await flow.open('mixed');
    const [press, report] = [flow.node('Press'), flow.node('Report')];
    await flow.expectBetween(flow.edges().first(), flow.handle(press, 'right'), flow.handle(report, 'left'));
    const box = await page.locator('.wl-pane').boundingBox();
    const at = { x: box?.x ?? 0, y: box?.y ?? 0 };
    await flow.drag({ x: at.x + 40, y: at.y + 60 }, { x: at.x + 600, y: at.y + 300 });
    for (const node of await flow.nodes().all()) await expect(node).toHaveClass(/\bselected\b/);
    const before = [await flow.center(press), await flow.center(report)];
    await flow.dragBy(report, 50, 70);
    await flow.settled(report);
    const after = [await flow.center(press), await flow.center(report)];
    const moves = after.map(({ x, y }, index) => [x - (before[index]?.x ?? 0), y - (before[index]?.y ?? 0)]);
    expect(moves[0]).toEqual(moves[1]);
    expect(moves[0]?.[1]).toBeGreaterThan(55);
  });

  test('an id that is there twice is reported, and the page goes on', async ({ flow, page }) => {
    await flow.open('mixed');
    await page.getByRole('button', { name: 'Declare an id twice' }).click();
    await expect(page.getByRole('status')).toContainText('"press"');
    const mill = flow.node('Mill');
    const before = await flow.center(mill);
    await flow.dragBy(mill, 0, 90);
    await flow.settled(mill);
    expect((await flow.center(mill)).y - before.y).toBeGreaterThan(75);
  });
});

test.describe('forms in nodes', () => {
  test('typing neither deletes nor moves the node', async ({ flow, page }) => {
    await flow.open('forms');
    const order = page.locator('form');
    await order.getByText('Order').click();
    await expect(order).toHaveClass(/\bselected\b/);
    const name = page.getByLabel('Name');
    await name.click();
    await page.keyboard.press('End');
    for (const key of ['Backspace', 'Backspace', 'ArrowLeft', 'l', 'ArrowRight', 'Space', 'x']) {
      await page.keyboard.press(key);
    }
    await expect(name).toHaveValue('lA x');
    await expect(flow.node('pays')).toContainText('lA x pays 3 euros');
    await page.getByLabel('Note').fill('two\nlines');
    await page.keyboard.press('Delete');
    await page.getByLabel('Size').selectOption('large');
    await expect(flow.node('pays')).toContainText('pays 4 euros');
    await expect(order).toBeVisible();
    await expect(page.locator('output')).toHaveText('0,0');
  });

  test('the mouse in a field does not drag the node, beside it it does', async ({ flow, page }) => {
    await flow.open('forms');
    await flow.dragBy(page.getByLabel('Name'), 60, 40);
    await expect(page.locator('output')).toHaveText('0,0');
    await flow.dragBy(page.locator('form').getByText('Order'), 60, 40);
    await expect(page.locator('output')).not.toHaveText('0,0');
  });

  test('out of the field, the same key deletes the node', async ({ flow, page }) => {
    await flow.open('forms');
    await page.locator('form').getByText('Order').click();
    await page.keyboard.press('Backspace');
    await expect(page.locator('form')).toHaveCount(0);
    await expect(flow.nodes()).toHaveCount(1);
  });
});
