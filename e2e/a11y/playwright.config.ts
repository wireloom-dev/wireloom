// The accessibility suite (WP-303): axe-core scans, keyboard walkthroughs, and what a scan cannot see.
// It runs against the examples application and against the pages in fixture/, which it builds itself.
// What it finds and tolerates is in known-findings.ts, what is missing in GAPS.md.
import type { PlaywrightTestConfig } from '@playwright/test';
import { port, suite } from '../../tools/build/playwright.base';

const examples = `http://localhost:${port(4205)}`;
export const fixture = `http://localhost:${port(4206)}`;

export default suite('a11y', {
  fullyParallel: true,
  use: { baseURL: examples },
  webServer: [
    {
      command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4205)}`,
      url: examples,
      reuseExistingServer: false,
    },
    {
      command: `node ../../../node_modules/@angular/cli/bin/ng.js build && node ../../../tools/build/serve.mjs dist/browser ${port(4206)}`,
      cwd: './fixture',
      env: { NG_CLI_ANALYTICS: 'false' },
      url: fixture,
      timeout: 300_000,
      reuseExistingServer: false,
    },
  ],
}) satisfies PlaywrightTestConfig;
