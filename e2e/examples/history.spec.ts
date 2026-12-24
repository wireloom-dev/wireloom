import type { Page } from '@playwright/test';
import { center, drag, edges, expect, handle, node, nodes, open, pages, selected, test } from './support';

pages('history');

const name = 'history-undo-redo';
const button = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const text = (page: Page, id: string) => page.getByLabel(`Text of note ${id}`);

/** Where a node is, in flow coordinates. */
const place = (page: Page, id: string) => node(page, id).evaluate((element) => element.style.transform);

/** A point of a node beside its text field. */
const edgeOf = async (page: Page, id: string) => {
  const box = await node(page, id).boundingBox();
  if (!box) throw new Error('not on the page');
  return { x: box.x + 5, y: box.y + box.height / 2 };
};

test('a drag, a connection and a deletion are taken back and brought back with the keyboard', async ({ page }) => {
  await open(page, name);
  const state = async () => ({
    places: await nodes(page).evaluateAll((all) =>
      all.map((each) => [(each as HTMLElement).dataset['id'], (each as HTMLElement).style.transform]),
    ),
    edges: await edges(page).evaluateAll((all) => all.map((each) => each.getAttribute('data-id'))),
    selected: await selected(page).evaluateAll((all) => all.map((each) => (each as HTMLElement).dataset['id'])),
  });
  await expect(button(page, 'undo')).toBeDisabled();
  const states = [await state()];

  const from = await edgeOf(page, '1');
  await drag(page, from, { x: from.x - 60, y: from.y + 40 });
  await expect.poll(() => place(page, '1')).not.toBe(states[0]?.places[0]?.[1]);
  states.push(await state());

  await drag(page, await center(handle(node(page, '2'), 'bottom')), await center(handle(node(page, '3'), 'top')));
  await expect(edges(page)).toHaveCount(2);
  states.push(await state());

  const second = await edgeOf(page, '2');
  await page.mouse.click(second.x, second.y);
  await expect(selected(page)).toHaveCount(1);
  await page.keyboard.press('Backspace');
  await expect(nodes(page)).toHaveCount(2);
  await expect(edges(page)).toHaveCount(0);
  states.push(await state());

  // WebKit reports a Mac on every system, so the flow listens to another key there than the browser itself.
  const mod = await page.evaluate(() => (navigator.userAgent.includes('Mac') ? 'Meta' : 'Control'));
  for (const expected of [states[2], states[1], states[0]]) {
    await page.keyboard.press(`${mod}+z`);
    await expect.poll(state).toEqual(expected);
  }
  await expect(button(page, 'undo')).toBeDisabled();
  for (const [index, expected] of states.slice(1).entries()) {
    await page.keyboard.press(index === 0 ? 'Control+y' : `${mod}+Shift+z`);
    await expect.poll(state).toEqual(expected);
  }
  await expect(button(page, 'redo')).toBeDisabled();
});

test('an arrow key that is held is one step', async ({ page }) => {
  await open(page, name);
  const before = await place(page, '1');
  const at = await edgeOf(page, '1');
  await page.mouse.click(at.x, at.y);
  for (let press = 0; press < 6; press += 1) await page.keyboard.down('ArrowRight');
  await page.keyboard.up('ArrowRight');
  await expect.poll(() => place(page, '1')).not.toBe(before);
  await button(page, 'undo').click();
  await expect.poll(() => place(page, '1')).toBe(before);
  await expect(button(page, 'undo')).toBeDisabled();
});

test('while typing the key belongs to the text field, and outside of it the words are one step', async ({ page }) => {
  await open(page, name);
  const from = await edgeOf(page, '3');
  await drag(page, from, { x: from.x, y: from.y + 40 });
  const moved = await place(page, '3');
  await text(page, '1').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' two');
  await expect(text(page, '1')).toHaveValue('Draft two');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(text(page, '1')).not.toHaveValue('Draft two');
  // The browser has undone the typing; the diagram has not moved.
  expect(await place(page, '3')).toBe(moved);

  await button(page, 'forget').click();
  await expect(button(page, 'undo')).toBeDisabled();
  await text(page, '2').fill('');
  await text(page, '2').pressSequentially('Check');
  await button(page, 'undo').click();
  await expect(text(page, '2')).toHaveValue('Review');
  await expect(button(page, 'undo')).toBeDisabled();
});

test('undo leaves alone what somebody else has done', async ({ page }) => {
  await open(page, name);
  const own = await place(page, '1');
  const other = button(page, 'somebody else moves Publish');
  await other.click();
  await expect(button(page, 'undo')).toBeDisabled();
  const from = await edgeOf(page, '1');
  await drag(page, from, { x: from.x - 60, y: from.y });
  await other.click();
  const theirs = await place(page, '3');
  await button(page, 'undo').click();
  await expect.poll(() => place(page, '1')).toBe(own);
  expect(await place(page, '3')).toBe(theirs);
});
