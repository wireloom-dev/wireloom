// The two Playwright layers, against the development build of the spike's application.
// E2E_BROWSERS selects the browsers, as in the suites of e2e/*. VIEWPORT_WRITE=binding renders the
// viewport transform through change detection instead of writing it in the event handler.
import { defineConfig, devices } from '@playwright/test';
import { port } from '../../tools/build/playwright.base';

const PORT = port(4313);
const origin = `http://localhost:${PORT}`;
// Read by the unmodified upstream spec: `.angular-flow__pane` and so on.
process.env['FRAMEWORK'] = 'angular';

const DEVICES = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};
const browsers = (process.env['E2E_BROWSERS'] ?? 'chromium').split(',') as (keyof typeof DEVICES)[];
const layers = [
  // The suite as WP-004 vendors it, unmodified. The spike's page serves one of its specs.
  { name: 'upstream', testDir: '../../upstream/tests/playwright/e2e', testMatch: 'pane.spec.ts' },
  { name: 'hydration', testDir: 'hydration', testMatch: '*.e2e.ts' },
];

export default defineConfig({
  outputDir: '../../test-results/spike-013',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: origin,
    trace: 'retain-on-failure',
    storageState: {
      cookies: [],
      origins: [
        { origin, localStorage: [{ name: 'viewport-write', value: process.env['VIEWPORT_WRITE'] ?? 'direct' }] },
      ],
    },
  },
  projects: layers.flatMap((layer) =>
    browsers.map((browser) => ({ ...layer, name: `${layer.name}-${browser}`, use: { ...DEVICES[browser] } })),
  ),
  webServer: {
    command: 'node dist/server/server.mjs',
    env: { PORT: String(PORT) },
    url: `${origin}/toy`,
    reuseExistingServer: false,
  },
});
