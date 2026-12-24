// Requests that are rendered at the same time by the same server share nothing.
import { expect, test } from '@playwright/test';

/** The HTML of a flow of `count` nodes that belong to `name`. */
const flowOf = (name: string, count: number) => ({
  url: `/request/${name}-${String(count)}`,
  ids: Array.from({ length: count }, (_, at) => `${name}-${String(at)}`),
});

const idsIn = (html: string) => [...html.matchAll(/data-testid="wl__node-([^"]+)"/g)].map(([, id]) => id);

test('each of many requests gets its own flow', async ({ request }) => {
  const flows = ['ada', 'bob', 'cleo', 'dan', 'eve', 'finn', 'gus', 'hal'].map((name, at) => flowOf(name, 3 + at * 5));
  const pages = await Promise.all(flows.map(async ({ url }) => (await request.get(url)).text()));
  expect(pages.map(idsIn)).toEqual(flows.map(({ ids }) => ids));
});

test('a page is the same whatever was rendered before it or with it', async ({ request }) => {
  const { url } = flowOf('ada', 4);
  const first = await (await request.get(url)).text();
  await request.get('/two-flows');
  const others = [url, flowOf('bob', 30).url, '/sized', url, '/headless', url];
  const pages = await Promise.all(others.map(async (one) => (await request.get(one)).text()));
  const again = pages.filter((_, at) => others[at] === url);
  expect(again).toHaveLength(3);
  // Also the ids the library counts, such as those of the markers and descriptions, begin anew.
  for (const html of again) expect(html).toBe(first);
});
