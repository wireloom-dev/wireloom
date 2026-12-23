import { expect, test } from '@playwright/test';

test('the examples app boots and updates without zone.js', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.getByRole('button')).toHaveText('Clicked 1');
  expect(await page.evaluate(() => 'Zone' in window)).toBe(false);
  expect(errors).toEqual([]);
});
