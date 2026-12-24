// Splits an upstream suite into the tests that must pass and the rest. The specs stay as they are:
// two Playwright projects run the same files, and each selects its tests by title.
import type { Project } from '@playwright/test';

/** What a failure in a project means; the reporter reads it from the project. */
export type Kind = 'own' | 'required' | 'pending';

export interface ProjectMetadata {
  kind: Kind;
  browser: string;
}

/** The parts of a title path: spec file, describe blocks, test. */
export const SEPARATOR = ' › ';

/** Whether every test is printed, not only a line per spec file: `pnpm e2e:parity --report`. */
export const reporting = process.env['PARITY_REPORT'] === '1';

/** Matches the title Playwright greps in: project, file, describe blocks and test, joined with spaces. The file comes with its path. */
function selectorOf(passing: readonly string[]): RegExp {
  const titles = passing.map((entry) => entry.replaceAll(SEPARATOR, ' ').replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'));
  // Without an entry the expression matches nothing.
  return titles.length === 0 ? /(?!)/ : new RegExp(`^\\S+ (\\S*[\\\\/])?(${titles.join('|')})$`);
}

/** The projects of one browser for the specs in `testDir`. */
export function upstreamProjects(browser: Project, testDir: string, passing: readonly string[]): Project[] {
  const name = browser.name ?? '';
  const selected = selectorOf(passing);
  const metadata = (kind: Kind): ProjectMetadata => ({ kind, browser: name });
  return [
    { ...browser, name: `required-${name}`, testDir, grep: selected, metadata: metadata('required') },
    {
      ...browser,
      name: `pending-${name}`,
      testDir,
      grepInvert: selected,
      metadata: metadata('pending'),
      // Most of these fail, and a failing test waits as long as it may. The gate only needs to run them;
      // the report also says which ones pass, so it gives them time. A listed test has the usual limits.
      timeout: reporting ? 10_000 : 3_000,
      expect: { timeout: reporting ? 2_000 : 500 },
      retries: 0,
      use: { ...browser.use, actionTimeout: reporting ? 2_000 : 500, trace: 'off' },
    },
  ];
}

/** The projects of our own specs next to the configuration. */
export function ownProjects(browsers: readonly Project[]): Project[] {
  return browsers.map((browser) => {
    const name = browser.name ?? '';
    return { ...browser, name: `own-${name}`, metadata: { kind: 'own', browser: name } satisfies ProjectMetadata };
  });
}
