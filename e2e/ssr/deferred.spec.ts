// A flow in `@defer (hydrate on viewport)`.
import { expect, test } from '@playwright/test';
import { compare, listen, open, settle } from './expect-hydrates';
import { KNOWN, expectFindings, findingsOf } from './known-findings';
import { MODES } from './pages';
import { developmentUrl } from './playwright.config';

for (const { mode, base } of MODES) {
  for (const { name, nodes } of [
    { name: 'kit', nodes: 6 },
    { name: 'headless', nodes: 3 },
    { name: 'portals', nodes: 3 },
  ]) {
    test(`${name}, ${mode}: server HTML until it is in the viewport, then a flow`, async ({ page }) => {
      const problems = listen(page);
      await open(page, `${developmentUrl}${base}deferred`);
      await settle(page);
      const block = page.getByTestId(name);
      const waiting = page.locator(
        '[data-testid="kit"][ngh], [data-testid="headless"][ngh], [data-testid="portals"][ngh]',
      );
      await expect(block.locator('.wl-node')).toHaveCount(nodes);
      await expect(block.locator('.wl-node').first()).toBeVisible();
      await expect(waiting).toHaveCount(3);

      await block.scrollIntoViewIfNeeded();
      await expect
        .poll(async () => (await block.locator('[ngh]').count()) === 0 || (await problems()).length > 0)
        .toBe(true);
      await expect(block).not.toHaveAttribute('ngh');
      await expect(waiting).toHaveCount(2);
      await settle(page);
      const node = block.locator('.wl-node').nth(1);
      await node.click({ position: { x: 12, y: 12 } });
      await expect(node).toHaveClass(/\bselected\b/);
      const { replaced, jumped } = await compare(page);
      expectFindings(findingsOf({ problems: await problems(), replaced, jumped }), []);
    });
  }
}

// Between a flow and a portal a trigger for hydration is not supported (ADR-0020). This is what happens then.
test('a toolbar inside a deferred part of a node', async ({ page }) => {
  const tool = page.getByText('Tool of a');
  const problems = listen(page);
  await open(page, `${developmentUrl}/deferred-portal`);
  expect(await page.evaluate(() => window.watched?.elements.some((one) => one.textContent === 'Tool of a'))).toBe(true);
  await settle(page);
  const found = (await tool.count()) === 0 ? ['its toolbar goes away'] : [];

  await page.getByRole('button', { name: 'Hydrate a' }).click();
  await expect.poll(async () => (await problems()).length > 0 || (await tool.isVisible())).toBe(true);
  if ((await problems()).length > 0) found.push('it does not hydrate');
  expectFindings(found, KNOWN['deferred part of a node'] ?? []);
});
