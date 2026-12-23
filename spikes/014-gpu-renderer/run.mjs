// Everything the spike claims: `node spikes/014-gpu-renderer/run.mjs` from the root, after
// `pnpm install`. Type check, build, behaviour checks, WASM benchmark. Needs rustc with the
// wasm32-unknown-unknown target. Frame times are separate and slow: `node measure.mjs`.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const modules = join(import.meta.dirname, '../../node_modules');

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: import.meta.dirname,
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    console.error(`\nfailed: ${command} ${args.join(' ')}`);
    process.exit(1);
  }
}

mkdirSync(join(import.meta.dirname, 'dist'), { recursive: true });
run(process.execPath, [join(modules, 'typescript/bin/tsc'), '-p', 'tsconfig.json', '--noEmit']);
run(process.execPath, [join(modules, '@angular/cli/bin/ng.js'), 'build', 'demo']);
run(process.execPath, ['check.mjs']);
run('rustc', [
  '--edition', '2021', '--target', 'wasm32-unknown-unknown', '--crate-type', 'cdylib',
  '-C', 'opt-level=3', '-C', 'target-feature=+simd128', '-C', 'strip=symbols',
  '-o', 'dist/kernels.wasm', 'wasm/kernels.rs',
]);
run(process.execPath, ['wasm/bench.mjs']);
