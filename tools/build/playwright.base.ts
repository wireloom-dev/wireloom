// Shared settings of the end-to-end suites in e2e/*. E2E_BROWSERS selects the browsers, e.g.
// `E2E_BROWSERS=chromium,firefox,webkit` (what CI runs).
import { createHash } from 'node:crypto';
import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

const DEVICES = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};

export function suite(name: string, config: PlaywrightTestConfig = {}): PlaywrightTestConfig {
  const browsers = (process.env['E2E_BROWSERS'] ?? 'chromium').split(',') as (keyof typeof DEVICES)[];
  return defineConfig({
    testDir: '.',
    outputDir: `../../test-results/${name}`,
    forbidOnly: !!process.env['CI'],
    retries: process.env['CI'] ? 1 : 0,
    reporter: 'list',
    projects: browsers.map((browser) => ({ name: browser, use: { ...DEVICES[browser] } })),
    ...config,
    use: { trace: 'retain-on-failure', ...config.use },
  });
}

/**
 * The port of a test server. Every worktree gets ports of its own, so agents on one machine can run the
 * suites at the same time; in the main checkout it is `base`.
 */
export function port(base: number): string {
  const worktree = /[\\/]\.worktrees[\\/]([^\\/]+)/.exec(process.cwd())?.[1];
  if (worktree === undefined) return String(base);
  const workPackage = /^WP-(\d{3})$/.exec(worktree)?.[1];
  // Far from the ports browsers refuse to open, such as 6000. Other worktrees come after the work packages.
  const place = workPackage
    ? Number(workPackage)
    : 1000 + (createHash('sha256').update(worktree).digest().readUInt32BE() % 499);
  return String(base + 10_000 + place * 20);
}
