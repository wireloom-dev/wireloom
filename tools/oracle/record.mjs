// Records the golden files: every differential test calls upstream once more and writes what it
// returned to golden/. Run with `pnpm --filter @wireloom/oracle record`.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
// Recordings of comparisons that no longer exist go away.
rmSync(new URL('golden/', import.meta.url), { recursive: true, force: true });

const result = spawnSync(
  'pnpm exec vitest run --config tools/build/vitest.kernel.config.mjs oracle.spec --coverage.enabled=false',
  { cwd: root, shell: true, stdio: 'inherit', env: { ...process.env, ORACLE_MODE: 'record' } },
);
process.exit(result.status ?? 1);
