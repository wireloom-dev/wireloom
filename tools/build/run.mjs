// Shared helper of the build scripts: run a command from the repository root and stop on failure.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Runs a shell command in the repository root; exits with its status when it fails. */
export function run(command, env = {}) {
  const result = spawnSync(command, { cwd: root, shell: true, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0) {
    console.error(`\nfailed: ${command}`);
    process.exit(result.status ?? 1);
  }
}

export const bin = (name) => `pnpm exec ${name}`;
