import type { Page } from '@playwright/test';
import { center, drag, edges, expect, handle, node, open, pages, test } from './support';

pages('ports');

const name = 'typed-ports';
const out = (page: Page, id: string) => handle(node(page, id), 'right');
const into = (page: Page, id: string) => handle(node(page, id), 'left');
const connect = async (page: Page, source: string, target: string) => {
  await drag(page, await center(out(page, source)), await center(into(page, target)));
};
const note = (page: Page) => page.locator('app-refusal-note');
const ends = (page: Page) =>
  edges(page).evaluateAll((all) => all.map((each) => each.getAttribute('aria-label')?.match(/\w+/g)?.slice(-3)));

test('a type that does not fit is refused, and the reason is on the page and announced', async ({ page }) => {
  await open(page, name);
  await connect(page, 'name', 'half');
  const reason = 'Not connected: Text does not fit Number.';
  await expect(note(page)).toHaveText(reason);
  await expect(page.locator('[aria-live]').filter({ hasText: reason })).toHaveCount(1);
  await expect(edges(page)).toHaveCount(0);
  await connect(page, 'count', 'half');
  await expect(edges(page)).toHaveCount(1);
  await expect(note(page)).toHaveText('Connect two ports.');
  // A number is no integer.
  await connect(page, 'half', 'index');
  await expect(note(page)).toHaveText('Not connected: Number does not fit Integer.');
  await expect(edges(page)).toHaveCount(1);
});

test('a port with its maximum refuses one more, and its edge can be moved', async ({ page }) => {
  await open(page, name);
  await connect(page, 'count', 'half');
  await expect(into(page, 'half')).toHaveAttribute('data-wl-port-full', '');
  // Two clicks ask the same rules.
  await out(page, 'year').click();
  await into(page, 'half').click();
  await expect(note(page)).toHaveText('Not connected: this port takes no more than 1 connection.');
  await expect(edges(page)).toHaveCount(1);

  // The source end of the edge goes to another node; the edge does not count against its own maximum.
  const anchor = page.locator('.angular-flow__edgeupdater-source');
  await drag(page, await center(anchor), await center(out(page, 'year')));
  await expect.poll(() => ends(page)).toEqual([['year', 'to', 'half']]);
  await connect(page, 'count', 'half');
  await expect(edges(page)).toHaveCount(1);
});

test('a stylesheet can tell the types apart, and what fits while somebody connects', async ({ page }) => {
  await open(page, name);
  const color = (id: string) => into(page, id).evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(new Set([await color('half'), await color('index'), await color('print')]).size).toBe(3);
  await drag(page, await center(out(page, 'name')), { x: 400, y: 20 }, { hold: true });
  await expect(into(page, 'index')).toHaveCSS('opacity', '0.25');
  await expect(into(page, 'print')).toHaveCSS('opacity', '1');
  await page.mouse.up();
  await expect(into(page, 'index')).toHaveCSS('opacity', '1');
});
