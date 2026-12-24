// US-303-01: axe-core on every generic test page, on the examples and on the pages of the fixture, in light,
// dark and forced-colours mode. The scan covers the flows, which is what the library renders; what a page
// writes around them is the page's. No rule is switched off.
import AxeBuilder from '@axe-core/playwright';
import { test, type Page } from '@playwright/test';
import { MODES, emulate, open, settle, type Mode } from './flow';
import { ATTRIBUTION, EDGE_LABEL, PAGE_BUTTON, PANEL_TEXT, expectFindings, scanFindings } from './known-findings';
import { PAGES, own } from './pages';

/** One line for each violation and element: the rule, the page, the mode and the element. */
async function scan(page: Page, name: string, mode: Mode): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).include('wire-loom').analyze();
  return violations.flatMap((violation) =>
    violation.nodes.map(({ target, html, any }) => {
      const element = target.join(' ');
      if (violation.id === 'color-contrast') {
        if (html.includes('aria-label="xyflow attribution"')) return ATTRIBUTION;
        if (html.includes('data-testid="measurement-status"')) return PANEL_TEXT;
        // Buttons the pages put into a toolbar or a panel; the controls of the library have an icon and no text.
        if (html.startsWith('<button type="button">')) return PAGE_BUTTON;
        if (element.includes('.angular-flow__edge-textwrapper')) return EDGE_LABEL;
      }
      const why = any.map(({ message }) => message).join(' ');
      return `${violation.id} on ${name} in ${mode} mode: ${element} (${violation.help}. ${why})`;
    }),
  );
}

for (const target of PAGES) {
  for (const mode of MODES) {
    test(`axe: ${target.name}, ${mode}`, async ({ page, browserName }) => {
      await emulate(page, mode);
      await open(page, target);
      expectFindings(await scan(page, target.name, mode), scanFindings(target.name, mode, browserName));
    });
  }
}

// The box only comes from a pointer, so no walkthrough meets it.
for (const mode of MODES) {
  test(`axe: components with a box around the selection, ${mode}`, async ({ page, browserName }) => {
    await emulate(page, mode);
    await open(page, own.components);
    await selectWithBox(page);
    expectFindings(
      await scan(page, 'components with a selection', mode),
      scanFindings('components', mode, browserName),
    );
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
