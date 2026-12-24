import type { Page } from '@playwright/test';
import { center, drag, expect, node, nodes, open, pages, test } from './support';

pages('persistence');

const name = 'persistence-autosave';

/** Moves the first node, waits for the save and says where the node is. */
const move = async (page: Page) => {
  const from = await center(node(page, 'idea'));
  await drag(page, from, { x: from.x + 120, y: from.y + 90 });
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  return center(node(page, 'idea'));
};

const places = { localStorage: 'local', IndexedDB: 'database', 'a storage of your own': 'session' };

for (const [place, value] of Object.entries(places)) {
  test(`a moved node is still there after a reload, from ${place}`, async ({ page }) => {
    await open(page, name);
    const start = await center(node(page, 'idea'));
    await page.getByLabel('Store in').selectOption(value);
    const moved = await move(page);
    expect(moved.x).toBeGreaterThan(start.x + 100);
    await page.reload();
    await expect(nodes(page)).toHaveCount(2);
    await page.getByLabel('Store in').selectOption(value);
    await expect.poll(() => center(node(page, 'idea'))).toEqual(moved);
  });
}

test('a page that is closed before the pause is over has saved all the same', async ({ page }) => {
  await open(page, name);
  const from = await center(node(page, 'idea'));
  await drag(page, from, { x: from.x + 120, y: from.y + 90 });
  const moved = await center(node(page, 'idea'));
  await page.reload();
  await expect.poll(() => center(node(page, 'idea'))).toEqual(moved);
});

test('a snapshot of version 1 is shown with its new names, and one that is broken is told and kept', async ({
  page,
}) => {
  await open(page, name);
  const stored = {
    type: 'wireloom/flow',
    format: 1,
    version: 1,
    nodes: [{ id: 'old', position: { x: 100, y: 200 }, data: { title: 'From version 1' } }],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
  const put = (value: object) =>
    page.evaluate((text) => {
      localStorage.setItem('wireloom-example', text);
    }, JSON.stringify(value));
  await put(stored);
  await page.reload();
  await expect(node(page, 'old')).toHaveText('From version 1');
  await put({ ...stored, version: 3 });
  // The message is in the console as well, which `test` would take for a fault of the page.
  await page.addInitScript(() => {
    console.warn = () => undefined;
  });
  await page.reload();
  await expect(page.getByText('this application knows 2')).toBeVisible();
  await expect(nodes(page)).toHaveCount(2);
  expect(await page.evaluate(() => localStorage.getItem('wireloom-example'))).toContain('"version":3');
});
