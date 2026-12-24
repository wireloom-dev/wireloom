// Builds the publishable packages into dist/, in layer order. The extension packages do not depend on each other,
// or say so in their manifests, so they are built at the same time.
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { EXTENSIONS, readExtension } from './extensions.mjs';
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

/** `ng build`, with its output only when it fails. */
function build(name) {
  return new Promise((done) => {
    const child = spawn(bin(`ng build ${name}`), { cwd: root, shell: true });
    const output = [];
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output.push(chunk));
    child.on('close', (code) => {
      if (code === 0) console.log(`Built @wireloom/${name}`);
      else console.error(`${Buffer.concat(output).toString('utf8')}\nfailed: ng build ${name}`);
      done(code === 0);
    });
  });
}

const waiting = new Map(EXTENSIONS.map((name) => [name, readExtension(root, name).uses]));
const running = new Map();
const LIMIT = Math.max(2, Math.min(4, availableParallelism() / 2));
let failed = false;
while (waiting.size + running.size > 0) {
  for (const [name, uses] of waiting) {
    if (running.size >= LIMIT) break;
    const unbuilt = EXTENSIONS.filter((other) => waiting.has(other) || running.has(other));
    if (unbuilt.some((other) => uses.has(`@wireloom/${other}`))) continue;
    waiting.delete(name);
    running.set(
      name,
      build(name).then((built) => {
        failed ||= !built;
        running.delete(name);
      }),
    );
  }
  if (running.size === 0) {
    console.error(`These extension packages need each other: ${[...waiting.keys()].join(', ')}.`);
    process.exit(1);
  }
  await Promise.race(running.values());
  if (failed) waiting.clear();
}
if (failed) process.exit(1);
