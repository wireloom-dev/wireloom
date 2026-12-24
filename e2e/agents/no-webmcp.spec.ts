// What everybody has today: a browser without the flag.
import { expect, test } from '@playwright/test';
import { expectHydrates } from '../ssr/expect-hydrates';
import { listen } from './console';
import { fixture } from './playwright.config';

test.use({ launchOptions: { args: [] } });

test('the page works, nothing throws, and development mode says once why no tool is registered', async ({ page }) => {
  const output = listen(page);
  await expectHydrates(page, `${fixture}/editor`);
  expect(await page.evaluate(() => 'modelContext' in document)).toBe(false);
  await page.getByRole('button', { name: 'Toggle' }).click();
  await page.getByRole('button', { name: 'Toggle' }).click();
  await expect(page.locator('.angular-flow__node')).toHaveCount(2);
  expect(output).toEqual([expect.stringMatching(/^warning: \[Wireloom\] webmcp-unavailable: /)]);
});

test('production says nothing, and the tools work inside the page', async ({ page }) => {
  const output = listen(page);
  await page.goto('/examples/agent-tools');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.locator('output')).toContainText('"ok": true');
  expect(output).toEqual([]);
});
