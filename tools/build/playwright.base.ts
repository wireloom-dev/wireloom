// Shared settings of the end-to-end suites in e2e/*. E2E_BROWSERS selects the browsers, e.g.
// `E2E_BROWSERS=chromium,firefox,webkit` (what CI runs).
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
 * The port of a test server. Every work package worktree gets ports of its own, so agents on one
 * machine can run the suites at the same time; everywhere else it is `base`.
 */
export function port(base: number): string {
  const workPackage = /[\\/]\.worktrees[\\/]WP-(\d{3})(?=[\\/]|$)/.exec(process.cwd())?.[1];
  // Far from the ports browsers refuse to open, such as 6000.
  return String(workPackage ? base + 10_000 + Number(workPackage) * 10 : base);
}
