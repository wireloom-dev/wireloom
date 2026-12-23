// Everything the spike claims, in order: `node spikes/010-dynamic-hosting/run.mjs` from the root,
// after `pnpm install`. `ng build host` and `ng build bench` use the angular.json next to this file.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const modules = join(import.meta.dirname, '../../node_modules');

function node(args, { fails = [] } = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: import.meta.dirname,
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
    encoding: 'utf8',
    stdio: fails.length ? 'pipe' : 'inherit',
  });
  const output = `${result.stdout}${result.stderr}`;
  const ok = fails.length
    ? result.status !== 0 && fails.every((expected) => output.includes(expected))
    : result.status === 0;
  if (!ok) {
    console.error(fails.length ? output : '', `\nfailed: node ${args.join(' ')}`);
    process.exit(1);
  }
}

const ng = join(modules, '@angular/cli/bin/ng.js');
node([join(modules, 'typescript/bin/tsc'), '-p', 'tsconfig.json', '--noEmit']);
node([join(modules, '@angular/compiler-cli/bundles/src/bin/ngc.js'), '-p', 'types/tsconfig.json'], {
  // The template checker must see through `wlNodeTypeOf` and reject a missing `svg:` prefix.
  fails: ["Property 'title' does not exist", "Property 'missing' does not exist", 'NG8001'],
});
node([ng, 'test', 'host']);
node([ng, 'build', 'host']);
node(['check-hydration.mjs']);
node([ng, 'build', 'host', '-c', 'production']);
node(['check-hydration.mjs']);
node([ng, 'build', 'bench']);
node(['measure.mjs']);
