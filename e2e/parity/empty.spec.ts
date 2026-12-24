import { expect, test } from '@playwright/test';

test('an empty flow renders, with the kit and with the directives', async ({ page }) => {
  const output: string[] = [];
  page.on('console', (message) => output.push(message.text()));
  page.on('pageerror', (error) => output.push(error.message));
  await page.goto('/empty');
  await expect(page.locator('wire-loom .angular-flow__viewport')).toBeAttached();
  await expect(page.locator('#headless .wl-viewport')).toBeAttached();
  for (const flow of ['wire-loom', '#headless']) {
    expect(await page.locator(flow).evaluate((element) => element.getBoundingClientRect().height)).toBe(300);
  }
  expect(output).toEqual([]);
});
