// The helper must pass a healthy page and fail for each of the two ways hydration goes wrong.
import { expect, test } from '@playwright/test';
import { expectHydrates } from './expect-hydrates';

test('a server-rendered component hydrates and answers input', async ({ page }) => {
  await expectHydrates(page, '/toy');
  await page.locator('app-pan-box .surface').hover();
  await page.mouse.wheel(0, -100);
  await expect(page.locator('app-pan-box .content')).toHaveAttribute('style', /scale\(1\.\d+/);
});

test('fails on a hydration error in the console', async ({ page }) => {
  // Damage the server HTML: the element the client template expects is a <p>.
  await page.route('**/toy', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/<p ([^>]*class="content"[^>]*)>(.*?)<\/p>/, '<em $1>$2</em>');
    await route.fulfill({ response, body });
  });
  await expect(expectHydrates(page, '/toy')).rejects.toThrow(/NG0?500/);
});

test('fails when an element changes identity without any error', async ({ page }) => {
  // `ngSkipHydration` throws the server DOM away and renders it again, silently.
  await expect(expectHydrates(page, '/toy-recreated')).rejects.toThrow(/identity/);
});

test('refuses a page that was not server-rendered', async ({ page }) => {
  await expect(expectHydrates(page, '/tests/generic/pane/general')).rejects.toThrow(/not server-rendered/);
});
