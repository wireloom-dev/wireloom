import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/** The root of the repository. */
export const root = fileURLToPath(new URL('../../../', import.meta.url));

export interface Result {
  readonly status: number | null;
  readonly stdout: string;
  /** What it printed to stdout, then what it printed to stderr. */
  readonly output: string;
}

/** Runs Playwright from inside a test, as a process that knows nothing about the run around it. */
export function playwright(args: string[], env: NodeJS.ProcessEnv = {}): Result {
  const inherited = Object.entries(process.env).filter(([name]) => !/^(TEST_|PLAYWRIGHT_|PW_|PARITY_|CI$)/.test(name));
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'test', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...Object.fromEntries(inherited), ...env },
    maxBuffer: 2 ** 26,
  });
  return { status, stdout, output: stdout + stderr };
}
