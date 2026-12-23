// pnpm exec playwright test -c spikes/016-input-pipeline/e2e/playwright.config.ts (after the build, see the report)
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env['PORT'] ?? 4216);

export default defineConfig({
  testDir: '.',
  // Not `.spec.ts`: the unit-test runner of the spike project would pick them up.
  testMatch: '**/*.e2e.ts',
  outputDir: '../../../test-results/spike-016',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: { command: `node serve.mjs`, url: `http://127.0.0.1:${port}`, env: { PORT: String(port) }, reuseExistingServer: false },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
