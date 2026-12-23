// Ported from xyflow tests/playwright/e2e/pane.spec.ts at 510a0c4 (MIT, webkid GmbH), same titles and steps.
// Wheel results are read at once, as upstream does; touch drag polls, as upstream does.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { FRAMEWORK, getTransform } from './utils';

type Point = { x: number; y: number };

async function getPaneDragPoints(pane: Locator) {
  const bounds = (await pane.boundingBox())!;
  const start = { x: bounds.x + bounds.width * 0.75, y: bounds.y + bounds.height * 0.75 };
  return { start, end: { x: start.x - 80, y: start.y - 80 } };
}

async function withTouchDrag(page: Page, start: Point, end: Point, assertions: () => Promise<void>) {
  const client = await page.context().newCDPSession(page);
  try {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 0 }] });
    for (let step = 1; step <= 4; step++) {
      const at = { x: start.x + ((end.x - start.x) * step) / 4, y: start.y + ((end.y - start.y) * step) / 4, id: 0 };
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at] });
    }
    await assertions();
  } finally {
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await client.detach();
  }
}

const pane = (page: Page) => page.locator(`.${FRAMEWORK}-flow__pane`);
const viewport = (page: Page) => page.locator(`.${FRAMEWORK}-flow__viewport`);
const open = async (page: Page, route: string) => {
  await page.goto(`/tests/generic/pane/${route}`);
  await page.waitForSelector('[data-id="first-edge"]', { state: 'attached' });
};

async function panBy100(page: Page) {
  const box = (await pane(page).boundingBox())!;
  const before = await getTransform(viewport(page));
  await pane(page).hover();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + 100, box.y + box.height * 0.5 + 100);
  const after = await getTransform(viewport(page));
  expect(100 - Math.floor(after.translateX - before.translateX)).toBeLessThan(1);
  expect(100 - Math.floor(after.translateY - before.translateY)).toBeLessThan(1);
  await page.mouse.up();
}

test.describe('Pane default', () => {
  test.beforeEach(({ page }) => open(page, 'general'));

  test('panning the pane moves it', ({ page }) => panBy100(page));

  test('scrolling the default pane zooms it', async ({ page }) => {
    const before = await getTransform(viewport(page));
    await pane(page).hover();
    await page.mouse.wheel(0, 100);
    expect((await getTransform(viewport(page))).scale).not.toBe(before.scale);
  });

  test.describe("minZoom & maxZoom", () => {
    for (const [name, delta, scale] of [["minZoom", 5000, 0.25], ["maxZoom", -5000, 4]] as const) {
      test(name, async ({ page }) => {
        await pane(page).hover();
        await page.mouse.wheel(delta, delta);
        expect((await getTransform(viewport(page))).scale).toBe(scale);
      });
    }
  });

  test('autoPanOnNodeDrag', async ({ page }) => {
    const before = await getTransform(viewport(page));
    await page.locator('[data-id="1"]').hover();
    await page.mouse.down();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    await page.mouse.move(2000, 2000, { steps: 100 });
    await page.mouse.up();
    const after = await getTransform(viewport(page));
    expect(after.translateX).not.toEqual(before.translateX);
    expect(after.translateY).not.toEqual(before.translateY);
  });

  test('autoPanOnConnect', async ({ page }) => {
    const before = await getTransform(viewport(page));
    await page.locator(`[data-id="1"] .${FRAMEWORK}-flow__handle`).hover();
    await page.mouse.down();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    await page.mouse.move(100, 100, { steps: 100 });
    const after = await getTransform(viewport(page));
    expect(after.translateX).not.toEqual(before.translateX);
    expect(after.translateY).not.toEqual(before.translateY);
  });
});

test.describe('Pane non-default', () => {
  test.beforeEach(({ page }) => open(page, 'non-defaults'));

  test('panOnScroll pans the pane on scrolling', async ({ page }) => {
    const before = await getTransform(viewport(page));
    await pane(page).hover();
    await page.mouse.wheel(100, 100);
    const after = await getTransform(viewport(page));
    expect(after.translateX).not.toBe(before.translateX);
    expect(after.translateY).not.toBe(before.translateY);
  });

  test('intialViewport', async ({ page }) => {
    expect(await getTransform(viewport(page))).toEqual({ translateX: 1.23, translateY: 9.87, scale: 1.234 });
  });

  test.describe('touch input', () => {
    test.use({ hasTouch: true });

    test('touch drag pans when primary mouse drag is reserved for selection', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'CDP touch input is only available in Chromium.');
      const { start, end } = await getPaneDragPoints(pane(page));
      const before = await getTransform(viewport(page));
      await withTouchDrag(page, start, end, async () => {
        await expect.poll(async () => (await getTransform(viewport(page))).translateX).not.toBe(before.translateX);
        await expect(page.locator(`.${FRAMEWORK}-flow__selection`)).toHaveCount(0);
      });
    });

    test('selection key keeps touch drag in selection mode', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'CDP touch input is only available in Chromium.');
      const { start, end } = await getPaneDragPoints(pane(page));
      const before = await getTransform(viewport(page));
      await page.keyboard.down('Shift');
      await expect(pane(page)).toHaveClass(/selection/);
      try {
        await withTouchDrag(page, start, end, async () => {
          await expect(page.locator(`.${FRAMEWORK}-flow__selection`)).toBeVisible();
          expect(await getTransform(viewport(page))).toEqual(before);
        });
      } finally {
        await page.keyboard.up('Shift');
      }
    });
  });

  test('primary mouse drag still creates a selection marquee', async ({ page }) => {
    const { start, end } = await getPaneDragPoints(pane(page));
    const before = await getTransform(viewport(page));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 4 });
    await expect(page.locator(`.${FRAMEWORK}-flow__selection`)).toBeVisible();
    expect(await getTransform(viewport(page))).toEqual(before);
    await page.mouse.up();
  });
});

