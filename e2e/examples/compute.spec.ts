import type { Page } from '@playwright/test';
import { expect, node, nodes, open, pages, test, viewport } from './support';

// 5,000 nodes need some seconds to render, and the machine is shared with the other specs.
test.describe.configure({ timeout: 120_000 });

pages('compute');

const readout = (page: Page) => page.locator('output');

/** Arranges the graph and returns where its first nodes are, in the coordinates of the flow. */
async function arrange(page: Page) {
  await page.getByRole('button', { name: 'arrange' }).click();
  await expect(readout(page)).toHaveText(/^arranged in \d+ ms/, { timeout: 60_000 });
  return Promise.all(
    ['0', '1', '24'].map((id) => node(page, id).evaluate((each: HTMLElement) => each.style.transform)),
  );
}

/**
 * Serves everything, the script of the worker as well, with a Content Security Policy. The Angular CLI has put a script
 * for the styles into the page, so that one is allowed too.
 */
async function withPolicy(page: Page, more = ''): Promise<void> {
  await page.context().route('**/*', async (route) => {
    const response = await route.fetch();
    const policy = `default-src 'self'; script-src 'self' 'unsafe-inline' ${more}; style-src 'self' 'unsafe-inline'`;
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy } });
  });
}

test('force-layout: the kernel runs in a worker, which starts with the first task', async ({ page }) => {
  await open(page, 'force-layout');
  expect(page.workers()).toHaveLength(0);
  await arrange(page);
  await expect(readout(page)).toContainText('WebAssembly');
  expect(page.workers()).toHaveLength(1);
  const boxes = await nodes(page).evaluateAll((all) =>
    all.map((each) => each.getBoundingClientRect().toJSON() as DOMRect),
  );
  for (const [index, one] of boxes.entries()) {
    for (const two of boxes.slice(index + 1)) {
      const apart = one.right <= two.left || two.right <= one.left || one.bottom <= two.top || two.bottom <= one.top;
      expect(apart).toBe(true);
    }
  }
});

test('force-layout: 5,000 nodes are arranged while the page answers, and the worker ends with the page', async ({
  page,
}, info) => {
  await open(page, 'force-layout');
  await page.getByRole('button', { name: '5000 nodes' }).click();
  await page.getByRole('button', { name: 'arrange' }).click();
  await expect.poll(() => page.workers().length).toBe(1);
  const before = await viewport(page);
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => viewport(page)).not.toBe(before);
  await expect(readout(page)).toHaveText(/^arranged in \d+ ms with WebAssembly/, { timeout: 60_000 });
  info.annotations.push({ type: 'time', description: (await readout(page).textContent()) ?? '' });
  // A link of the application, so that the page goes and the document stays.
  await page.evaluate(() => {
    history.pushState(null, '', '/examples/auto-layout');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect.poll(() => page.workers().length).toBe(0);
});

test('force-layout: the same places with and without the permission to compile WebAssembly', async ({ page }) => {
  await withPolicy(page, `'wasm-unsafe-eval'`);
  await open(page, 'force-layout');
  const allowed = await arrange(page);
  await expect(readout(page)).toContainText('WebAssembly');

  await page.context().unrouteAll({ behavior: 'wait' });
  await withPolicy(page);
  await open(page, 'force-layout');
  const forbidden = await arrange(page);
  await expect(readout(page)).toContainText('JavaScript');
  expect(forbidden).toEqual(allowed);
});
