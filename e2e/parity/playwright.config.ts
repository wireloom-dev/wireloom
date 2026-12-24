// Two suites against the examples application: our own specs in this directory, and the vendored
// upstream suite, unmodified. Which upstream tests must pass is in passing/*.txt.
import type { PlaywrightTestConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { port, suite } from '../../tools/build/playwright.base';
import { readPassing } from './ratchet/passing';
import { ownProjects, upstreamProjects } from './ratchet/projects';

const url = `http://localhost:${port(4200)}`;
const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

// The upstream specs build their selectors from it: `.angular-flow__node`.
process.env['FRAMEWORK'] = 'angular';

const base = suite('parity', {
  use: { baseURL: url },
  webServer: {
    command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4200)}`,
    url,
    reuseExistingServer: false,
  },
});
// One project per browser of E2E_BROWSERS; each becomes three below.
const browsers = base.projects ?? [];
const passing = readPassing(here('passing'));

export default {
  ...base,
  fullyParallel: true,
  // Resolves @wireloom/kernel, which the import shims in upstream/packages name, to the built package.
  tsconfig: './tsconfig.json',
  reporter: './ratchet/reporter.ts',
  projects: [
    ...ownProjects(browsers),
    ...browsers.flatMap((browser) => upstreamProjects(browser, here('../../upstream/tests/playwright/e2e'), passing)),
  ],
} satisfies PlaywrightTestConfig;
