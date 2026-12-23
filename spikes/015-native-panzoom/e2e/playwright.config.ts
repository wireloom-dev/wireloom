// pnpm exec playwright test -c spikes/015-native-panzoom/e2e/playwright.config.ts (after the build, see the report)
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env['PORT'] ?? 4215);

export default defineConfig({
  testDir: '.',
  // Not `.spec.ts`: the unit-test runner of the spike project would pick them up.
  testMatch: '**/*.e2e.ts',
  outputDir: '../../../test-results/spike-015',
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
