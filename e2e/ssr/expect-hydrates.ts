// Hydration layer. `expectHydrates` loads a server-rendered page and fails on
//   - any console error or uncaught exception, and any hydration warning (NG05xx),
//   - any element of the server HTML that is no longer the same object after hydration.
//
// Identity is captured when the parser is done and before the first module script runs: that is
// the `interactive` ready state. Run it against a DEVELOPMENT build: a production build does not
// check the DOM while hydrating, so a mismatch logs nothing.
import { expect, type ConsoleMessage, type Page } from '@playwright/test';

const HYDRATION = /NG0?5\d\d|hydrat/i;

/** `message.text()` of a logged `Error` is just "Error" in Firefox, so read the arguments. */
async function textOf(message: ConsoleMessage): Promise<string> {
  const parts = await Promise.all(
    message.args().map((arg) => arg.evaluate((value) => (value instanceof Error ? value.message : String(value)))),
  );
  return parts.join(' ') || message.text();
}

export async function expectHydrates(page: Page, url: string, { root = 'body' } = {}): Promise<void> {
  const problems: Promise<string>[] = [];
  page.on('pageerror', (error) => problems.push(Promise.resolve(error.message)));
  page.on('console', (message) => {
    const type = message.type();
    if (type === 'error' || (type === 'warning' && HYDRATION.test(message.text()))) problems.push(textOf(message));
  });

  await page.addInitScript((selector) => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      const elements = [...document.querySelectorAll(`${selector} *:not(script)`)];
      Object.assign(window, { __server: elements, __annotated: !!document.querySelector('[ngh]') });
    });
  }, root);

  await page.goto(url);
  expect(
    await page.evaluate(() => (window as unknown as { __annotated: boolean }).__annotated),
    `${url} was not server-rendered with hydration annotations, so nothing would be checked`,
  ).toBe(true);
  // Angular removes each `ngh` annotation when it claims the element; a failure ends the wait too.
  await expect.poll(async () => problems.length > 0 || (await page.locator('[ngh]').count()) === 0).toBe(true);

  const replaced = await page.evaluate(() =>
    (window as unknown as { __server: Element[] }).__server
      .filter((element) => !element.isConnected)
      .map((element) => element.outerHTML.slice(0, 80)),
  );
  expect(await Promise.all(problems), 'console errors during hydration').toEqual([]);
  expect(replaced, 'elements whose identity changed across hydration').toEqual([]);
}
