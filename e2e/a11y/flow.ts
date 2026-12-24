import { expect, type Page } from '@playwright/test';
import type { TestPage } from './pages';

export const MODES = ['light', 'dark', 'forced-colors'] as const;
export type Mode = (typeof MODES)[number];

/** Before `open`. WebKit has no forced colours: there the third mode is the light one again. */
export async function emulate(page: Page, mode: Mode): Promise<void> {
  await page.emulateMedia(
    mode === 'forced-colors' ? { colorScheme: 'light', forcedColors: 'active' } : { colorScheme: mode },
  );
}

/** Opens a page and waits until its flows have drawn what they have. */
export async function open(page: Page, { url, flows, load }: TestPage): Promise<void> {
  await page.goto(url);
  await expect(page.locator('wire-loom.angular-flow')).toHaveCount(flows);
  if (load) await page.getByRole('button', { name: load, exact: true }).click();
  // Not every node: some custom nodes of the test pages ask for what is not built yet, and stay empty.
  await expect(page.locator('.angular-flow__node').filter({ visible: true }).first()).toBeVisible();
  await settle(page);
}

/** Two frames, for what follows a change: edges, a view that fits, a transform. */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}
