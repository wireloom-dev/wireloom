import { expect, test } from '@playwright/test';
import { expectHydrates } from '../ssr/expect-hydrates';
import { toolNames, waitForTool } from './agent';
import { listen } from './console';
import { fixture } from './playwright.config';

test('a page with the adapter is rendered on the server and hydrates without a word', async ({ page }) => {
  const output = listen(page);
  await expectHydrates(page, `${fixture}/editor`);
  await waitForTool(page, 'graph_describe');
  expect(output).toEqual([]);
});

test('the server registers nothing: without the scripts of the page there is no tool', async ({ page }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto(`${fixture}/editor`);
  await expect(page.locator('.angular-flow__node')).toHaveCount(2);
  expect(await toolNames(page)).toEqual([]);
});
