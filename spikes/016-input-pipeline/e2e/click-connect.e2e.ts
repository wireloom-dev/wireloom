// Ported from xyflow tests/playwright/e2e/click-connect.spec.ts at 510a0c4 (MIT, webkid GmbH).
import { expect, test, type Page } from '@playwright/test';
import { FRAMEWORK } from './utils';

async function openFixture(page: Page, route = 'click-connect') {
  const events: string[] = [];
  page.on('console', (message) => events.push(message.text()));
  await page.goto(`/tests/generic/pane/${route}`);
  return events;
}

const count = (events: string[], name: string) => () => events.filter((e) => e.startsWith(name)).length;
const source = (page: Page) => page.locator('[data-id="1"] .source');
const targetHandle = (page: Page) => page.locator('[data-id="2"] .target');
const pane = (page: Page) => page.locator(`.${FRAMEWORK}-flow__pane`);
const edges = (page: Page) => page.locator(`.${FRAMEWORK}-flow__edge`);

async function dragPane(page: Page) {
  const bounds = (await pane(page).boundingBox())!;
  await page.mouse.move(bounds.x + 20, bounds.y + 20);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 100, bounds.y + 100, { steps: 4 });
}

test.describe('Click connections', () => {
  for (const route of ['click-connect', 'click-connect-selection']) {
    test(`pane click cancels a pending connection (${route})`, async ({ page }) => {
      const events = await openFixture(page, route);
      await source(page).click();
      await expect.poll(count(events, 'click-connect-start')).toBe(1);
      await pane(page).click({ position: { x: 20, y: 20 } });
      await expect.poll(count(events, 'click-connect-end')).toBe(1);
      await expect.poll(count(events, 'pane-click')).toBe(1);
      const end = JSON.parse(events.find((e) => e.startsWith('click-connect-end'))!.slice('click-connect-end '.length));
      expect(end).toMatchObject({ isValid: null, toNode: null, toHandle: null, toPosition: null });
      expect(end).not.toHaveProperty('inProgress');
      await targetHandle(page).click();
      await expect(edges(page)).toHaveCount(0);
      await expect.poll(count(events, 'click-connect-start')).toBe(2);
    });
  }

  test('panning does not cancel a pending click connection', async ({ page }) => {
    const events = await openFixture(page);
    await source(page).click();
    await expect.poll(count(events, 'click-connect-start')).toBe(1);
    const viewport = page.locator(`.${FRAMEWORK}-flow__viewport`);
    const before = await viewport.getAttribute('style');
    await dragPane(page);
    await page.mouse.up();
    await expect(viewport).not.toHaveAttribute('style', before!);
    await targetHandle(page).click();
    await expect(edges(page)).toHaveCount(1);
    await expect.poll(count(events, 'pane-click')).toBe(0);
  });

  test('clicking another handle still completes a connection', async ({ page }) => {
    const events = await openFixture(page);
    await source(page).click();
    await expect.poll(count(events, 'click-connect-start')).toBe(1);
    await targetHandle(page).click();
    await expect(edges(page)).toHaveCount(1);
    await expect.poll(count(events, 'click-connect-end')).toBe(1);
  });

  test('dragging a selection does not cancel a pending click connection', async ({ page }) => {
    const events = await openFixture(page, 'click-connect-selection');
    await source(page).click();
    await expect.poll(count(events, 'click-connect-start')).toBe(1);
    await dragPane(page);
    await expect(page.locator(`.${FRAMEWORK}-flow__selection`)).toBeVisible();
    await page.mouse.up();
    await expect(page.locator(`.${FRAMEWORK}-flow__selection`)).toHaveCount(0);
    await targetHandle(page).click();
    await expect(edges(page)).toHaveCount(1);
    await expect.poll(count(events, 'pane-click')).toBe(0);
    await expect.poll(count(events, 'click-connect-end')).toBe(1);
  });

  test('clicking a node does not cancel a pending click connection', async ({ page }) => {
    const events = await openFixture(page);
    await source(page).click();
    await expect.poll(count(events, 'click-connect-start')).toBe(1);
    await page.locator(`.${FRAMEWORK}-flow__node[data-id="2"]`).click();
    await targetHandle(page).click();
    await expect(edges(page)).toHaveCount(1);
    await expect.poll(count(events, 'click-connect-start')).toBe(1);
  });

  test('dropping a dragged connection on the pane does not fire pane click', async ({ page }) => {
    const events = await openFixture(page);
    await source(page).hover();
    await page.mouse.down();
    await page.mouse.move(100, 100, { steps: 4 });
    await expect(page.locator(`.${FRAMEWORK}-flow__connection`)).toBeAttached();
    await page.mouse.up();
    await expect(page.locator(`.${FRAMEWORK}-flow__connection`)).toHaveCount(0);
    await pane(page).click({ position: { x: 20, y: 20 } });
    await expect.poll(count(events, 'pane-click')).toBe(1);
    expect(count(events, 'click-connect-end')()).toBe(0);
    expect(count(events, 'click-connect-start')()).toBe(0);
  });
});
