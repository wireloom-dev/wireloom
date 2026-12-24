import { expect, test } from '@playwright/test';

test('the examples app boots, and the header leads to an example without zone.js', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/examples');
  await expect(page.getByRole('heading', { name: 'Examples' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'pane/general' })).toBeVisible();

  const choice = page.getByRole('combobox', { name: 'Select an example' });
  await choice.selectOption({ label: 'Color mode' });
  await expect(page).toHaveURL(/\/examples\/color-mode$/);
  await expect(page).toHaveTitle('Color mode - Wireloom examples');
  await expect(page.locator('wire-loom')).toBeVisible();

  await page.getByRole('link', { name: 'Wireloom examples' }).click();
  await expect(choice).toHaveValue('');
  expect(await page.evaluate(() => 'Zone' in window)).toBe(false);
  expect(errors).toEqual([]);
});
