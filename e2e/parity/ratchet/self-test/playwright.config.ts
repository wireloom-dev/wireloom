// The ratchet around the throw-away specs: the projects and the reporter of the parity suite, without a
// server and without a browser. Run by ratchet.spec.ts.
import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readPassing } from '../passing';
import { ownProjects, upstreamProjects } from '../projects';

const here = fileURLToPath(new URL('.', import.meta.url));
const browser = { name: 'none' };

export default defineConfig({
  outputDir: process.env['SELF_TEST_OUTPUT'] ?? '',
  workers: 1,
  reporter: '../reporter.ts',
  projects: [
    ...ownProjects([{ ...browser, testMatch: 'own.fixture.ts' }]),
    ...upstreamProjects(
      { ...browser, testMatch: 'throw-away.fixture.ts' },
      here,
      readPassing(process.env['SELF_TEST_PASSING'] ?? ''),
    ),
  ],
});
