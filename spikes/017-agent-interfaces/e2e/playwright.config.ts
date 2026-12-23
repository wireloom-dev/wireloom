// pnpm build && pnpm e2e. CHANNEL=chrome runs the installed Chrome instead of Playwright's Chromium.
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env['PORT'] ?? 4317);
const channel = process.env['CHANNEL'];
const browser = { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) };

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  outputDir: '../../../test-results/spike-017',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: 'node ../dist/agents/server/server.mjs',
    url: `http://127.0.0.1:${port}`,
    env: { PORT: String(port) },
    reuseExistingServer: false,
  },
  projects: [
    // chrome://flags/#enable-webmcp-testing; `--enable-features=WebMCPTesting` does not switch it on.
    {
      name: 'webmcp',
      testIgnore: '**/no-webmcp.e2e.ts',
      use: { ...browser, launchOptions: { args: ['--enable-blink-features=WebMCP'] } },
    },
    { name: 'no-webmcp', testMatch: ['**/no-webmcp.e2e.ts'], use: browser },
  ],
});
