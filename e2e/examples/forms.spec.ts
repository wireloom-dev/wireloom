import type { Page } from '@playwright/test';
import { drag, expect, node, nodes, open, pages, test } from './support';

pages('forms');

const name = 'forms-in-nodes';
const undo = (page: Page) => page.getByRole('button', { name: 'undo', exact: true });
const saved = async (page: Page): Promise<Record<string, unknown>[]> =>
  JSON.parse((await page.locator('.saved').textContent()) ?? '') as Record<string, unknown>[];

for (const [index, id] of ['signal', 'reactive'].entries()) {
  const first = ['Draft', 'Review'][index] ?? '';

  test(`${id}: what is typed is in the diagram, as one step to undo`, async ({ page }) => {
    await open(page, name);
    const title = node(page, id).getByLabel('Title');
    await expect(title).toHaveValue(first);
    await title.click();
    await page.keyboard.press('Home');
    await page.keyboard.type('The ');
    // The caret has stayed in its place, although each key goes through the data and back.
    await expect(title).toHaveValue(`The ${first}`);
    await expect.poll(async () => (await saved(page))[index]?.['title']).toBe(`The ${first}`);
    await node(page, id).getByLabel('Done').click();
    await undo(page).click();
    await expect(node(page, id).getByLabel('Done')).toBeChecked({ checked: index === 0 });
    await undo(page).click();
    await expect(title).toHaveValue(first);
    await expect(undo(page)).toBeDisabled();
    expect((await saved(page))[index]?.['title']).toBe(first);
  });

  test(`${id}: an invalid value stays in the field, and out of the diagram`, async ({ page }) => {
    await open(page, name);
    const title = node(page, id).getByLabel('Title');
    await title.fill('');
    await expect(node(page, id).getByText('A task needs a title.')).toBeVisible();
    await node(page, id).getByLabel('Hours').fill('8');
    await expect.poll(async () => (await saved(page))[index]).toMatchObject({ title: first, hours: 8 });
    await page.getByRole('button', { name: 'somebody else renames both' }).click();
    await expect(title).toHaveValue('Theirs');
    await expect(node(page, id).getByText('A task needs a title.')).toBeHidden();
  });

  test(`${id}: a drag in a field selects its text, and keys edit it`, async ({ page }) => {
    await open(page, name);
    const place = () => node(page, id).evaluate((element) => element.style.transform);
    const before = await place();
    const title = node(page, id).getByLabel('Title');
    const box = await title.boundingBox();
    if (!box) throw new Error('not on the page');
    const y = box.y + box.height / 2;
    // Along the text: below it, Linux and macOS select up to the end of the line, and Windows up to the pointer.
    await drag(page, { x: box.x + box.width - 4, y }, { x: box.x - 30, y });
    expect(await place()).toBe(before);
    await page.keyboard.press('Backspace');
    await expect(title).toHaveValue('');
    await page.keyboard.press('Delete');
    await page.keyboard.press('ArrowRight');
    await expect(nodes(page)).toHaveCount(2);
    expect(await place()).toBe(before);
  });
}

test('a form beside the diagram follows the selection', async ({ page }) => {
  await open(page, name);
  const title = page.getByLabel('Title of the selected task');
  await expect(title).toBeHidden();
  await node(page, 'signal').getByText('Signal Form').click();
  await expect(title).toHaveValue('Draft');
  await title.fill('From the panel');
  await expect(node(page, 'signal').getByLabel('Title')).toHaveValue('From the panel');
  await node(page, 'reactive').getByText('Reactive Form').click();
  await expect(title).toHaveValue('Review');
});
