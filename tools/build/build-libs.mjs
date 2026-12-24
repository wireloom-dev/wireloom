// Builds the three publishable packages into dist/, in layer order.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bin, root, run } from './run.mjs';

const out = join(root, 'dist/kernel');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
run(bin('tsc -p packages/kernel/tsconfig.lib.json'));

// The kernel is plain `tsc` output (docs/adr/0018-library-builds.md), so its manifest is written here.
const manifest = JSON.parse(readFileSync(join(root, 'packages/kernel/package.json'), 'utf8'));
manifest.exports = {
  '.': { types: './public-api.d.ts', default: './public-api.js' },
  './package.json': { default: './package.json' },
};
manifest.types = './public-api.d.ts';
manifest.module = './public-api.js';
writeFileSync(join(out, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
for (const file of ['LICENSE', 'NOTICE']) copyFileSync(join(root, file), join(out, file));
console.log('Built @wireloom/kernel');

run(bin('ng build primitives'));
run(bin('ng build core'));
run('node packages/schematics/build.mjs');
