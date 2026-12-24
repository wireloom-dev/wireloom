import type { Page } from '@playwright/test';
import { center, drag, edges, expect, node, nodes, open, pages, test } from './support';

pages('ag-ui');

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('the copilot asks before it deletes, and undo takes back what it added', async ({ page }) => {
  await open(page, 'ag-ui-copilot');
  const talk = page.getByRole('list', { name: 'Conversation' });

  await press(page, 'Delete the drafts');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('draft-2');
  await page.keyboard.press('Escape');
  await expect(talk).toContainText('I was not allowed to do that');
  await expect(nodes(page)).toHaveCount(4);

  await press(page, 'Add a review step');
  await expect(nodes(page)).toHaveCount(5);
  await expect(edges(page)).toHaveCount(3);
  await expect(talk).toContainText('Done.');
  // WebKit reports a Mac on every system, so the flow listens to another key there than the browser itself.
  const mod = await page.evaluate(() => (navigator.userAgent.includes('Mac') ? 'Meta' : 'Control'));
  await page.locator('.angular-flow__pane').click({ position: { x: 600, y: 20 } });
  await page.keyboard.press(`${mod}+z`);
  await expect(nodes(page)).toHaveCount(4);
  await expect(edges(page)).toHaveCount(1);

  await press(page, 'Delete the drafts');
  await dialog.getByRole('button', { name: 'Allow' }).click();
  await expect(nodes(page)).toHaveCount(2);
});

test('a node can be dragged while the agent draws, and stays where it was put', async ({ page }) => {
  await open(page, 'ag-ui-shared-state');
  await press(page, 'Let the agent draw');
  await expect(node(page, '1')).toBeVisible();
  const place = () => node(page, '1').evaluate((element) => element.style.transform);
  const before = await place();
  const from = await center(node(page, '1'));
  await drag(page, from, { x: from.x + 300, y: from.y });
  const after = await place();
  expect(after).not.toBe(before);
  await expect(page.getByRole('status')).toHaveText('The diagram is ready.');
  await expect(nodes(page)).toHaveCount(5);
  await expect(edges(page)).toHaveCount(4);
  expect(await place()).toBe(after);

  await press(page, 'Send a change that does not fit');
  await expect(page.getByRole('status')).toContainText('Refused: There is nothing at this path.');
  await expect(node(page, '0')).toHaveText('Order');
});

test('the workflow lights up, asks, and goes on with the answer', async ({ page }) => {
  await open(page, 'ag-ui-workflow');
  // A step is short, so what the node shows is written down as it changes.
  const shown = await node(page, 'collect').evaluateHandle((element) => {
    const texts: string[] = [];
    new MutationObserver(() => texts.push(element.querySelector('.word')?.textContent ?? '')).observe(element, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return texts;
  });
  await press(page, 'Run the workflow');
  await expect(node(page, 'approve')).toContainText('waits for you');
  expect(await shown.jsonValue()).toEqual(['working', 'done']);
  await expect(page.getByRole('status')).toHaveText('The agent has a question.');
  await press(page, 'Publish it');
  await expect(node(page, 'publish')).toContainText('done');
  await expect(page.getByRole('status')).toHaveText('The report is published.');
});
