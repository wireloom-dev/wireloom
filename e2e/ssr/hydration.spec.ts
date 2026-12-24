import { expect, test } from '@playwright/test';
import { developmentUrl } from './playwright.config';
import { expectHydrates } from './expect-hydrates';

test('the server sends the empty flows', async ({ request }) => {
  const html = await (await request.get('/')).text();
  expect(html).toMatch(/<wire-loom[^>]*class="[^"]*angular-flow/);
  expect(html).toContain('angular-flow__viewport');
  expect(html).toMatch(/<div[^>]* wlflow=""[^>]*class="[^"]*wl-flow/);
});

test('the empty flows hydrate in place and print nothing', async ({ page }) => {
  const output: string[] = [];
  page.on('console', (message) => output.push(message.text()));
  await expectHydrates(page, developmentUrl);
  // What Angular itself says in every development build.
  const angular = /^Angular (hydrated|is running in development mode)/;
  expect(output.filter((text) => !angular.test(text))).toEqual([]);
});
