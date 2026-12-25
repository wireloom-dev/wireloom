import type { Page } from '@playwright/test';
import { center, edges, expect, node, nodes, open, pages, selected, test } from './support';

pages('clipboard');

const name = 'clipboard-copy-paste';

/** What the user would answer. Only Chromium can be told; the others get a clipboard that the tabs share. */
test.beforeEach(async ({ context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    return;
  }
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          localStorage.setItem('clipboard', text);
          return Promise.resolve();
        },
        readText: () => Promise.resolve(localStorage.getItem('clipboard') ?? ''),
      },
    });
  });
});

const flow = (page: Page, id: 'left' | 'right') => page.locator(`wire-loom[id="${id}"]`);
const nodesOf = (page: Page, id: 'left' | 'right') => flow(page, id).locator('.angular-flow__node');
const button = (page: Page, id: 'left' | 'right', label: string) =>
  flow(page, id).getByRole('button', { name: label, exact: true });

/** A free place in a flow, near its lower right corner. */
const free = async (page: Page, id: 'left' | 'right') => {
  const box = await flow(page, id).boundingBox();
  if (!box) throw new Error('not on the page');
  return { x: box.x + box.width * 0.7, y: box.y + box.height * 0.8 };
};

/** The key the flow listens to. Playwright's WebKit says it is a Mac on every system, and the flow believes it. */
const mod = (page: Page) => page.evaluate(() => (navigator.userAgent.includes('Mac') ? 'Meta' : 'Control'));

/** Selects a node by a click beside its text field. */
const pick = async (page: Page, id: string) => {
  const box = await flow(page, 'left').locator(`.angular-flow__node[data-id="${id}"]`).boundingBox();
  if (!box) throw new Error('not on the page');
  await page.mouse.click(box.x + box.width - 14, box.y + box.height - 6);
  await expect(selected(page)).toHaveCount(1);
};

test('a group is copied with the keys and pasted at the pointer of the other flow, and undone as one step', async ({
  page,
}) => {
  await open(page, name);
  await pick(page, 'team');
  await page.keyboard.press(`${await mod(page)}+c`);
  const at = await free(page, 'right');
  // A click gives the flow the focus, which is what the keys go to.
  await page.mouse.click(at.x, at.y);
  await page.keyboard.press(`${await mod(page)}+v`);
  await expect(nodesOf(page, 'right')).toHaveCount(4);
  await expect(nodesOf(page, 'left')).toHaveCount(4);
  await expect(flow(page, 'right').locator('.angular-flow__edge')).toHaveCount(1);
  const pasted = flow(page, 'right').locator('.angular-flow__node-group');
  await expect
    .poll(async () => {
      const middle = await center(pasted);
      return Math.max(Math.abs(middle.x - at.x), Math.abs(middle.y - at.y));
    })
    .toBeLessThan(2);
  await expect(flow(page, 'right').getByLabel(/^Text of/)).toHaveCount(3);

  await page.keyboard.press(`${await mod(page)}+z`);
  await expect(nodesOf(page, 'right')).toHaveCount(1);
});

test('cut and duplicate work with the keys', async ({ page }) => {
  await open(page, name);
  await pick(page, 'grace');
  await page.keyboard.press(`${await mod(page)}+d`);
  await expect(nodesOf(page, 'left')).toHaveCount(5);
  await expect(selected(page)).toHaveCount(1);
  await page.keyboard.press(`${await mod(page)}+x`);
  await expect(nodesOf(page, 'left')).toHaveCount(4);
  await expect(node(page, 'grace')).toBeVisible();
  await page.keyboard.press(`${await mod(page)}+v`);
  await expect(nodesOf(page, 'left')).toHaveCount(5);
});

test('what one tab has copied is pasted in another one', async ({ page, context }) => {
  await open(page, name);
  await pick(page, 'team');
  await button(page, 'left', 'copy').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('wireloom/elements');
  const other = await context.newPage();
  await open(other, name);
  await button(other, 'right', 'paste').click();
  await expect(nodesOf(other, 'right')).toHaveCount(4);
  await expect(nodes(page)).toHaveCount(5);

  // A sentence somebody has copied since is nothing for a flow.
  await other.evaluate(() => navigator.clipboard.writeText('a sentence'));
  await button(other, 'right', 'paste').click();
  await expect(nodesOf(other, 'right')).toHaveCount(4);
});

test('in a text field the keys belong to the browser', async ({ page, browserName }) => {
  await open(page, name);
  await pick(page, 'grace');
  const field = page.getByLabel('Text of grace');
  await field.click();
  await page.evaluate(() => {
    const keys: KeyboardEvent[] = [];
    window.addEventListener('keydown', (event) => keys.push(event), true);
    // Read once every listener has had the key.
    Object.assign(window, {
      taken: () => keys.map(({ key, defaultPrevented }) => `${key} ${String(defaultPrevented)}`),
    });
  });
  const flowKey = await mod(page);
  await page.keyboard.press(`${flowKey}+c`);
  await page.keyboard.press(`${flowKey}+v`);
  const taken = await page.evaluate(() => (window as unknown as { taken: () => string[] }).taken());
  // The key that selects several is heard in a field too, as upstream. Alone it does nothing there.
  expect(taken.filter((key) => !key.startsWith(flowKey))).toEqual(['c false', 'v false']);
  await expect(nodes(page)).toHaveCount(5);

  // The clipboard of Playwright's WebKit gives back nothing on Windows, on a page without a flow as well.
  if (browserName === 'webkit') return;
  await field.fill('Grace');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('End');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(field).toHaveValue('GraceGrace');
  await expect(nodes(page)).toHaveCount(5);
});

test('without the permission the flows of the page exchange nodes through the memory', async ({ page }) => {
  await page.addInitScript(() => {
    const refuse = () => Promise.reject(new DOMException('Denied.', 'NotAllowedError'));
    Object.defineProperty(navigator, 'clipboard', { value: { readText: refuse, writeText: refuse } });
  });
  await open(page, name);
  await pick(page, 'team');
  await button(page, 'left', 'copy').click();
  await button(page, 'right', 'paste').click();
  await expect(nodesOf(page, 'right')).toHaveCount(4);
  await expect(edges(page)).toHaveCount(3);
});
