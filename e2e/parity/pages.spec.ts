// Every page the vendored suite opens exists and renders cleanly, whether or not its features do.
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './ratchet/playwright-cli';

const PAGES = [
  '/examples/backgrounds',
  '/examples/color-mode',
  '/examples/measurement-race',
  ...['general', 'reconnect'].map((name) => `/tests/generic/edges/${name}`),
  '/tests/generic/node-toolbar/general',
  ...['auto-pan', 'connection-updates', 'data-updates', 'general', 'intersection-origin', 'parent-extent-autopan'].map(
    (name) => `/tests/generic/nodes/${name}`,
  ),
  ...['activation-keys', 'click-connect', 'click-connect-selection', 'general', 'non-defaults'].map(
    (name) => `/tests/generic/pane/${name}`,
  ),
  '/tests/generic/viewport/transitions',
];

/** What a stub throws when a part that is built already asks it for something. */
const STUB = /Not implemented yet: WP-\d{3}\./;

/** Collects what goes wrong on a page. A part that waits for another work package is noted on the test. */
function watch(page: Page): string[] {
  const errors: string[] = [];
  const add = (text: string): void => {
    const stub = STUB.exec(text)?.[0];
    if (stub) test.info().annotations.push({ type: 'stub', description: stub });
    else errors.push(text);
  };
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') add(message.text());
  });
  page.on('pageerror', (error) => {
    add(error.message);
  });
  return errors;
}

for (const path of PAGES) {
  test(`${path} renders a flow without an error`, async ({ page }) => {
    const errors = watch(page);
    await page.goto(path);
    const flows = page.locator('wire-loom.angular-flow');
    await expect(flows).toHaveCount(path === '/examples/backgrounds' ? 4 : 1);
    await expect(flows.first().locator('.angular-flow__pane .angular-flow__viewport')).toBeAttached();
    // The suite clicks and drags at places that only exist when the flow fills the window.
    const box = await flows.first().boundingBox();
    expect(box?.height).toBeGreaterThan(path.startsWith('/tests/') ? 719 : 600);
    expect(errors).toEqual([]);
  });
}

test('the list has every address the vendored specs open', () => {
  const directory = join(root, 'upstream/tests/playwright/e2e');
  const sources = readdirSync(directory).map((name) => readFileSync(join(directory, name), 'utf8'));
  const opened = sources.flatMap((source) =>
    [...source.matchAll(/\.goto\(\s*(['"`])(.+?)\1/g)].map(([, , address]) => address ?? ''),
  );
  expect(opened.length).toBeGreaterThan(15);
  expect(sources.join('').match(/\.goto\(/g)).toHaveLength(opened.length);
  const missing = opened.filter((address) => {
    const pattern = new RegExp(`^${address.replace(/\$\{\w+\}/g, '[^/]+')}$`);
    return !PAGES.some((path) => pattern.test(path));
  });
  expect(missing).toEqual([]);
});

test('the specs of functions open no page', () => {
  const source = readFileSync(join(root, 'upstream/tests/playwright/e2e/reconnect-edge.spec.ts'), 'utf8');
  expect(source).not.toContain('goto');
});

test('a feature work package may not change a page', () => {
  const { workPackages } = JSON.parse(readFileSync(join(root, 'plan/manifest.json'), 'utf8')) as {
    workPackages: { id: string; role: string; owns: string[] }[];
  };
  const app = 'apps/examples/src/app';
  const owners = workPackages.filter(({ owns }) =>
    owns.some((path) => [`${app}/generic-tests`, `${app}/examples/parity`].some((sealed) => path.startsWith(sealed))),
  );
  expect(owners.filter(({ role }) => role !== 'integrator').map(({ id }) => id)).toEqual(['WP-003']);
});
