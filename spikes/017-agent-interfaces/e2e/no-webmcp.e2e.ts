import { expect, test } from '@playwright/test';
import { fromServer, open, ready } from './page';

for (const binding of ['direct', 'angular']) {
  test(`${binding} binding in a browser without WebMCP: same page, zero console output`, async ({ page }) => {
    const output = await open(page, `?binding=${binding}`);
    await ready(page);
    expect(await page.evaluate(() => 'modelContext' in document)).toBe(false);
    await expect(page.getByTestId('status')).toHaveText('ready 0');
    await expect(page.locator('li')).toContainText('webmcp-unsupported');
    await expect(page.locator('[data-node]')).toHaveCount(2);
    expect(await fromServer(page, '[data-node="a"]')).toBe(true);
    await page.getByRole('button', { name: 'Destroy one' }).click();
    await expect(page.locator('[data-node]')).toHaveCount(0);
    expect(output).toEqual([]);
  });
}
