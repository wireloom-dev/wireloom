import { expect, test } from '@playwright/test';
import { fromServer, open } from './page';

test('a scripted A2UI message renders a flow and one action goes back', async ({ page }) => {
  const output = await open(page, '?a2ui');
  await expect(page.locator('spike-a2ui-flow [data-node]')).toHaveCount(2);
  await expect(page.locator('[data-node="ship"]')).toContainText('Catalog content in a node');
  await page.getByRole('button', { name: 'Ship' }).click();
  await expect(page.getByTestId('actions')).toContainText('nodeSelected');
  const action = await page.getByTestId('actions').textContent();
  console.log(`action ${action}`);
  expect(JSON.parse(action ?? '{}')).toMatchObject({
    name: 'nodeSelected',
    context: { nodeId: 'ship' },
    sourceComponentId: 'root',
  });
  expect(output).toEqual([]);
});

test('A2UI on the server: the Angular component renders, the Web Components of the basic catalog do not', async ({
  request,
  page,
}) => {
  const response = await request.get('/?a2ui');
  const html = await response.text();
  expect(response.status()).toBe(200);
  expect(html).toContain('data-node="plan"');
  expect(html).not.toContain('Catalog content in a node');
  const output = await open(page, '?a2ui');
  await expect(page.locator('spike-a2ui-flow [data-node]')).toHaveCount(2);
  console.log(`server node reused on the client: ${await fromServer(page, '[data-node="plan"]')}`);
  expect(output).toEqual([]);
});
