import type { PlaywrightTestConfig } from '@playwright/test';
import { port, suite } from '../../tools/build/playwright.base';

export const url = `http://localhost:${port(4204)}/`;

/** This one asks nothing of the protocol of Chromium. */
const EVERY_BROWSER = '**/first-frame.spec.ts';

/**
 * The settings of the scenario tests and of the measurement: the same browser, the same server. Chromium only:
 * the script time and the heap come from its protocol. The other browsers draw the first frame.
 */
export function benchSuite(config: PlaywrightTestConfig): PlaywrightTestConfig {
  const base = suite('bench', {
    workers: 1,
    ...config,
    use: {
      baseURL: url,
      // A trace costs time in the page.
      trace: 'off',
      launchOptions: {
        // The next frame starts when the last one is done, not at the next refresh of the screen.
        args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'],
      },
    },
    webServer: {
      // Builds the reference application as well: `pnpm build` does not know it. It takes two seconds.
      command: `pnpm -C ../../apps/bench run build:reference && node server.mjs ${port(4204)}`,
      url,
      reuseExistingServer: false,
    },
  });
  const projects = (base.projects ?? [])
    .filter(({ name }) => name === 'chromium' || !config.testMatch)
    .map((project) =>
      project.name === 'chromium'
        ? project
        : { ...project, testMatch: EVERY_BROWSER, use: { ...project.use, launchOptions: {} } },
    );
  return { ...base, projects };
}
