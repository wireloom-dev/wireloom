// US-303-01, US-313-04: axe-core on every generic test page, on the examples and on the pages of the fixture, in
// light, dark and forced-colours mode. The scan covers the flows, which is what the library renders; what a page
// writes around them is the page's. No rule is switched off and no finding is let pass.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { contrast, paint } from './colours';
import { MODES, emulate, open, settle, type Mode } from './flow';
import { PAGES, own } from './pages';

/** One line for each violation and element: the rule, the page, the mode and the element. */
async function scan(page: Page, name: string, mode: Mode, flow = 'wire-loom'): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).include(flow).analyze();
  return violations.flatMap((violation) =>
    violation.nodes.map(({ target, any }) => {
      const why = any.map(({ message }) => message).join(' ');
      return `${violation.id} on ${name} in ${mode} mode: ${target.join(' ')} (${violation.help}. ${why})`;
    }),
  );
}

for (const target of PAGES) {
  for (const mode of MODES) {
    test(`axe: ${target.name}, ${mode}`, async ({ page }) => {
      await emulate(page, mode);
      await open(page, target);
      expect(await scan(page, target.name, mode)).toEqual([]);
    });
  }
}

for (const mode of MODES) {
  // The box only comes from a pointer, so no walkthrough meets it.
  test(`axe: components with a box around the selection, ${mode}`, async ({ page }) => {
    await emulate(page, mode);
    await open(page, own.components);
    await selectWithBox(page);
    expect(await scan(page, 'components with a selection', mode)).toEqual([]);
  });

  test(`axe: a headless flow, ${mode}`, async ({ page }) => {
    await emulate(page, mode);
    await page.goto(own.components.url.replace('components', 'headless'));
    await expect(page.locator('.board .task').first()).toBeVisible();
    await settle(page);
    expect(await scan(page, 'headless', mode, '.board')).toEqual([]);
  });
}

// axe judges no lines and borders (WCAG 1.4.11), and leaves out a link it cannot see the background of.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`the colours axe cannot judge, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, contrast: 'no-preference' });
    await open(page, own.walkthrough);
    const behind = await paint(page, '.angular-flow', 'background-color');
    // G1. Its own background is half transparent, over the one of the flow.
    expect(contrast(await paint(page, '.angular-flow__attribution a', 'color'), behind)).toBeGreaterThan(4.5);
    // G18: a selected edge is told apart from the others by its lightness.
    const edge = await paint(page, '.angular-flow__edge-path', 'stroke');
    await page.locator('.angular-flow__edge').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.angular-flow__edge.selected')).toHaveCount(1);
    expect(contrast(await paint(page, '.selected .angular-flow__edge-path', 'stroke'), edge)).toBeGreaterThan(3);
  });

  // G19: React Flow's own colours are fainter. Who asks the system for more contrast gets it.
  test(`lines and borders with more contrast, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, contrast: 'more' });
    await open(page, own.walkthrough);
    const behind = await paint(page, '.angular-flow', 'background-color');
    const inMiniMap = await paint(page, '.angular-flow__minimap', 'background-color');
    expect({
      edge: contrast(await paint(page, '.angular-flow__edge-path', 'stroke'), behind) > 3,
      border: contrast(await paint(page, '.angular-flow__node', 'border-top-color'), behind) > 3,
      minimap: contrast(await paint(page, '.angular-flow__minimap-node', 'fill'), inMiniMap) > 3,
    }).toEqual({ edge: true, border: true, minimap: true });
  });
}

async function selectWithBox(page: Page): Promise<void> {
  await page.keyboard.down('Shift');
  await page.mouse.move(150, 90);
  await page.mouse.down();
  await page.mouse.move(800, 450, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.locator('.angular-flow__nodesselection-rect').waitFor();
  await settle(page);
}
