// US-303-04: every interactive element of the library has a name, and the names come from the message table.
import { expect, test, type Page } from '@playwright/test';
import { open, settle } from './flow';
import { NAMELESS, NAMELESS_SELECTION, NOT_TRANSLATED, expectFindings } from './known-findings';
import { PAGES, own } from './pages';

/** What can have the focus or be pressed, and the flow, whose role `application` needs a name. */
const INTERACTIVE = 'wire-loom, wire-loom :is([tabindex], button, a[href], input, select, textarea, [role="button"])';

/** The kinds of interactive element that are in the accessibility tree without a name. */
async function nameless(page: Page): Promise<Set<string>> {
  const found = new Set<string>();
  for (const element of await page.locator(INTERACTIVE).filter({ visible: true }).all()) {
    // The first line is the element: its role, and its name in quotes when it has one.
    const [line = ''] = (await element.ariaSnapshot()).split('\n');
    if (/^- '?[a-z]+ "/.test(line)) continue;
    found.add(
      await element.evaluate((node) => {
        if (node.matches('wire-loom')) return 'flow';
        if (node.matches('.angular-flow__node')) return 'node';
        if (node.matches('.angular-flow__nodesselection-rect')) return 'box around the selection';
        return node.outerHTML.slice(0, 200);
      }),
    );
  }
  return found;
}

for (const target of PAGES) {
  test(`every interactive element has a name: ${target.name}`, async ({ page }) => {
    await open(page, target);
    expectFindings(await nameless(page), NAMELESS);
  });
}

test('every interactive element has a name: the box around a selection', async ({ page }) => {
  await open(page, own.components);
  await page.keyboard.down('Shift');
  await page.mouse.move(150, 90);
  await page.mouse.down();
  await page.mouse.move(800, 450, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.locator('.angular-flow__nodesselection-rect').waitFor();
  expectFindings(await nameless(page), [...NAMELESS, NAMELESS_SELECTION]);
});

test('leaves no default text when every message is replaced', async ({ page }) => {
  await open(page, own.translated);
  // A move, for the announcement.
  await page.locator('.angular-flow__node[data-id="b"]').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#angular-flow__aria-live-parts')).toHaveText(/QQ bewegt right /);
  await settle(page);

  const said = await page.locator('wire-loom').evaluate((flow) => {
    const found: string[] = [];
    for (const element of [flow, ...flow.querySelectorAll('*')]) {
      // Content of the application: the label of a node or an edge, and what it put into a toolbar.
      if (element.closest('.angular-flow__node-toolbar')) continue;
      for (const name of ['aria-label', 'aria-roledescription', 'title', 'alt', 'placeholder']) {
        const value = element.getAttribute(name);
        if (value) found.push(`${name}: ${value}`);
      }
      if (element.matches('title, [id^="angular-flow__node-desc"], [id^="angular-flow__edge-desc"], [aria-live]')) {
        found.push(`text: ${element.textContent.trim()}`);
      }
    }
    return found;
  });
  // What the application named itself.
  const given = /: (Remove the selection|Help|Alpha|Beta|Gamma)$/;
  const untranslated = said
    .filter((text) => !text.includes('QQ') && !given.test(text))
    // An added button says its name twice, as label and as tooltip.
    .map((text) => text.replace(/^(title|aria-label): (Delete the selection)$/, 'button: $2'));
  expect(said.filter((text) => text.includes('QQ')).length).toBeGreaterThan(10);
  expectFindings(untranslated, NOT_TRANSLATED);
});
