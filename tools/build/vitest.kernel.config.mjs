// The kernel and the differential tests run in plain Node: no DOM, no Angular, no injected globals.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  root,
  resolve: {
    alias: {
      '@wireloom/kernel': `${root}packages/kernel/src/public-api.ts`,
      '@wireloom/oracle': `${root}tools/oracle/src/index.ts`,
    },
  },
  test: {
    // Pure functions, the longest a second alone. The limit only ends a loop without an end, also on a busy machine.
    testTimeout: 60_000,
    name: 'kernel',
    environment: 'node',
    include: ['packages/kernel/src/**/*.spec.ts', 'tools/oracle/**/*.spec.ts'],
    coverage: {
      enabled: true,
      provider: 'v8',
      reportsDirectory: 'coverage/kernel',
      reporter: ['text-summary'],
      include: ['packages/kernel/src/**/*.ts'],
      exclude: ['**/*.spec.ts', '**/*.test-d.ts', '**/public-api.ts', '**/index.ts', '**/testing/**'],
      thresholds: { lines: 95, branches: 95 },
    },
  },
});
