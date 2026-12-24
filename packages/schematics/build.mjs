// Builds the schematics into the built core package: `node packages/schematics/build.mjs`, after `ng build core`.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const core = join(here, '../../dist/core');
const out = join(core, 'schematics');

if (!existsSync(join(core, 'package.json'))) {
  console.error('schematics: dist/core is not built; run `ng build core` first.');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const compiled = spawnSync(process.execPath, [tsc, '-p', join(here, 'tsconfig.build.json')], { stdio: 'inherit' });
if (compiled.status !== 0) process.exit(compiled.status ?? 1);

for (const file of ['collection.json', 'migrations.json']) cpSync(join(here, file), join(out, file));
for (const name of readdirSync(join(here, 'src'), { withFileTypes: true })) {
  const schema = join(here, 'src', name.name, 'schema.json');
  if (name.isDirectory() && existsSync(schema)) cpSync(schema, join(out, name.name, 'schema.json'));
  const files = join(here, 'src', name.name, 'files');
  if (name.isDirectory() && existsSync(files)) cpSync(files, join(out, name.name, 'files'), { recursive: true });
}
// The package of the library is an ES module; this directory is not.
writeFileSync(join(out, 'package.json'), '{\n  "type": "commonjs"\n}\n');
console.log('Built the schematics of @wireloom/core');
