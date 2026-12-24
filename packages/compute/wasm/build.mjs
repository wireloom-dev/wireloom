// Builds the kernel. Only somebody who changes the kernel needs this, and Rust; everybody else uses what is committed.
//   node packages/compute/wasm/build.mjs           builds force.rs and writes the files that come from it
//   node packages/compute/wasm/build.mjs --check   builds it and fails when the committed files are different
//
// Written are `force.wasm`, the same bytes as text in `src/force-binary.ts`, and `build.json`, by which
// `src/force-binary.spec.ts` knows without Rust whether the three belong together.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = import.meta.dirname;
const temporary = mkdtempSync(join(tmpdir(), 'wireloom-wasm-'));
const built = join(temporary, 'force.wasm');
const flags = [
  ...['--edition', '2021', '--target', 'wasm32-unknown-unknown', '--crate-type', 'cdylib', '--crate-name', 'force'],
  ...['-C', 'opt-level=3', '-C', 'codegen-units=1', '-C', 'panic=abort', '-C', 'strip=symbols'],
  ...['-C', 'target-feature=+simd128', '-D', 'warnings'],
  // The arrays start behind what the kernel uses itself, and it needs little stack.
  ...['-C', 'link-arg=--export=__heap_base', '-C', 'link-arg=-zstack-size=16384'],
];

let bytes;
try {
  // In this directory, so that `rust-toolchain.toml` counts and the source has a path without a machine in it.
  const { status } = spawnSync('rustc', [...flags, '-o', built, 'force.rs'], { cwd: directory, stdio: 'inherit' });
  if (status !== 0) throw new Error('rustc failed. `rustup toolchain install` in packages/compute/wasm may help.');
  bytes = readFileSync(built);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

const text = bytes.toString('base64');
const lines = text.match(/.{1,100}/g) ?? [];
const hash = (content) => createHash('sha256').update(content).digest('hex');
const source = (name) => hash(readFileSync(join(directory, name), 'utf8').replaceAll('\r\n', '\n'));
const files = {
  'force.wasm': bytes,
  '../src/force-binary.ts': [
    '// Written by wasm/build.mjs. Do not edit.',
    '',
    '/** `wasm/force.wasm` in base64: a file of its own would need a rule in the build of every application. */',
    'export const FORCE_WASM =',
    ...lines.map((line, index) => `  '${line}'${index < lines.length - 1 ? ' +' : ';'}`),
    '',
  ].join('\n'),
  'build.json': `${JSON.stringify(
    {
      sources: Object.fromEntries(['force.rs', 'rust-toolchain.toml', 'build.mjs'].map((name) => [name, source(name)])),
      wasm: hash(bytes),
    },
    null,
    2,
  )}\n`,
};

if (process.argv.includes('--check')) {
  const different = Object.entries(files).filter(([name, content]) => {
    const committed = readFileSync(join(directory, name));
    return !committed.equals(Buffer.from(content));
  });
  for (const [name] of different) console.error(`${name} is not what force.rs gives. Run this script without --check.`);
  if (different.length > 0) process.exit(1);
  console.log(`force.wasm, ${bytes.length} B, is what force.rs gives.`);
} else {
  for (const [name, content] of Object.entries(files)) writeFileSync(join(directory, name), content);
  console.log(`Wrote force.wasm, ${bytes.length} B.`);
}
