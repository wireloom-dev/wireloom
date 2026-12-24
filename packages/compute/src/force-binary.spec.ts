// Whether the committed binary belongs to the source next to it. It needs no Rust: `wasm/build.mjs` has written down
// what it was built from.
/// <reference types="node" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { FORCE_WASM } from './force-binary';

const read = (name: string) => readFileSync(`packages/compute/wasm/${name}`);
const hash = (content: string | Uint8Array) => createHash('sha256').update(content).digest('hex');
const build = JSON.parse(read('build.json').toString()) as { sources: Record<string, string>; wasm: string };

it.each(['force.rs', 'rust-toolchain.toml', 'build.mjs'])(
  '%s has not changed since the kernel was built. When it has, run `node packages/compute/wasm/build.mjs`',
  (name) => {
    expect(hash(read(name).toString().replaceAll('\r\n', '\n'))).toBe(build.sources[name]);
  },
);

it('the text that ships is the binary', () => {
  expect(hash(read('force.wasm'))).toBe(build.wasm);
  expect(FORCE_WASM).toBe(read('force.wasm').toString('base64'));
});

it('the binary has no path of the machine that built it', () => {
  expect(read('force.wasm').toString('latin1')).not.toMatch(/[A-Za-z]:\\|\/home\/|\/Users\/|\.cargo|\.rustup/);
});
