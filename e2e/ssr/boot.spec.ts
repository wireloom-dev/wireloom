import { expect, test } from '@playwright/test';

test('the server renders the page and the browser hydrates it', async ({ page, request }) => {
  const html = await (await request.get('/')).text();
  expect(html).toContain('ng-server-context="ssr"');
  expect(html).toContain('Clicked 0');

  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.getByRole('button')).toHaveText('Clicked 1');
  expect(errors).toEqual([]);
});
