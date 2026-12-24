import type { Page } from '@playwright/test';
import { center, drag, edges, expect, node, open, pages, test } from './support';

pages('routing');

const way = (page: Page, id: string): Promise<string | null> =>
  page.locator(`.angular-flow__edge[data-id="${id}"] .angular-flow__edge-path`).getAttribute('d');

/** The nodes an edge is drawn over, apart from the two it joins, whose handles it touches. */
const covered = (page: Page): Promise<string[]> =>
  edges(page).evaluateAll((all) =>
    all.flatMap((edge) => {
      const path = edge.querySelector<SVGPathElement>('.angular-flow__edge-path');
      const matrix = path?.getScreenCTM();
      if (!path || !matrix) return ['an edge without a path'];
      const id = edge.getAttribute('data-id') ?? '';
      const points = Array.from({ length: 400 }, (_, index) =>
        path.getPointAtLength((path.getTotalLength() * index) / 399).matrixTransform(matrix),
      );
      return [...document.querySelectorAll('.angular-flow__node')].flatMap((other) => {
        const name = other.getAttribute('data-id') ?? '';
        const { left, top, right, bottom } = other.getBoundingClientRect();
        if (id.split('-').includes(name)) return [];
        const isOver = points.some(({ x, y }) => x > left && x < right && y > top && y < bottom);
        return isOver ? [`${id} over ${name}`] : [];
      });
    }),
  );

test('routed-edges: a node that is dragged into the way of an edge is gone around, and undo brings the way back', async ({
  page,
}) => {
  await open(page, 'routed-edges');
  expect(await covered(page)).toEqual([]);
  const before = await way(page, 'Web-Reports');
  const cache = await center(node(page, 'Cache'));
  const web = await center(node(page, 'Web'));
  await drag(page, cache, { x: cache.x, y: web.y + (cache.y - web.y) * 0.3 });
  await expect.poll(() => way(page, 'Web-Reports')).not.toBe(before);
  expect(await covered(page)).toEqual([]);
  await page.getByRole('button', { name: 'undo' }).click();
  await expect.poll(() => way(page, 'Web-Reports')).toBe(before);
  await expect(page.getByRole('button', { name: 'undo' })).toBeDisabled();
});

test('routed-edges-large: a worker leads the edges of 1,000 nodes, and moving one concerns only the ones near it', async ({
  page,
}) => {
  await open(page, 'routed-edges-large');
  expect(page.workers()).toHaveLength(0);
  await page.getByRole('button', { name: '1000 nodes, in a worker' }).click();
  await expect.poll(() => page.workers().length).toBe(1);
  const led = async () => Number(/led (\d+) of/.exec((await page.locator('output').textContent()) ?? '')?.[1]);
  await expect.poll(led).toBeGreaterThan(500);
  await expect(edges(page).first()).toBeVisible();
  const from = await center(node(page, '35'));
  await drag(page, from, { x: from.x + 60, y: from.y + 30 });
  await expect.poll(led).toBeLessThan(40);
  // The worker shares the machine with the other tests.
  await expect.poll(() => covered(page), { timeout: 20_000 }).toEqual([]);
});
