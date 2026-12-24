import type { Page } from '@playwright/test';
import { expect, node, nodes, open, pages, test } from './support';

pages('animation');

const button = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const place = (page: Page, id: string) => node(page, id).evaluate((element) => element.style.transform);
// Firefox leaves a second value of 0 out.
const AT_LEFT = /^translate\(-200px(, 0px)?\)$/;
const marker = (page: Page) => page.locator('.wl-animated-edge__marker').first();

test('nodes travel to their places, and undo takes the whole journey back in one step', async ({ page }) => {
  await open(page, 'animate-nodes');
  const before = await place(page, '1');
  await button(page, 'zigzag').click();
  await expect(button(page, 'cancel')).toBeEnabled();
  await expect(button(page, 'cancel')).toBeDisabled();
  await expect.poll(() => place(page, '1')).toMatch(AT_LEFT);
  expect(await place(page, '4')).toBe('translate(200px, 300px)');
  await button(page, 'undo').click();
  await expect.poll(() => place(page, '1')).toBe(before);
  await expect(button(page, 'undo')).toBeDisabled();
});

test('a marker travels along its edge', async ({ page }) => {
  await open(page, 'animated-edges');
  const first = await marker(page).getAttribute('transform');
  await expect.poll(() => marker(page).getAttribute('transform')).not.toBe(first);
});

test('with reduced motion nodes arrive at once and the marker stands still, until the setting changes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'animate-nodes');
  await button(page, 'zigzag').click();
  await expect.poll(() => place(page, '1')).toMatch(AT_LEFT);
  await expect(button(page, 'cancel')).toBeDisabled();

  await open(page, 'animated-edges');
  const still = await marker(page).getAttribute('transform');
  await page.waitForTimeout(300);
  expect(await marker(page).getAttribute('transform')).toBe(still);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => marker(page).getAttribute('transform')).not.toBe(still);
});

test('a thousand nodes arrive', async ({ page }) => {
  await open(page, 'animate-large');
  await button(page, '1000 nodes').click();
  await expect(nodes(page)).toHaveCount(1000, { timeout: 20_000 });
  await button(page, 'animate').click();
  await expect(page.locator('output')).toHaveText('arrived', { timeout: 30_000 });
});
