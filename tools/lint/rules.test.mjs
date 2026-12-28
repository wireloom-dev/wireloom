// Every project rule has a fixture that proves it fires, and one that proves it stays quiet where
// the code is legitimate. Run with `pnpm lint:fixtures`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint, Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { findUpstream } from '../build/check-upstream.mjs';
import { findCycle } from './cycles.mjs';
import layers from './layers.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Fixtures are not files of the TypeScript program, so type-aware rules are off for them.
const eslint = new ESLint({
  cwd: root,
  overrideConfig: [{ files: ['**/*.ts'], ...tseslint.configs.disableTypeChecked }],
});

const KERNEL = 'packages/kernel/src/lib/graph/fixture.ts';
const PRIM = 'packages/primitives/src/lib/node/fixture.ts';
const WEBMCP = 'packages/primitives/webmcp/fixture.ts';
const KIT = 'packages/core/src/lib/nodes/fixture.ts';
const WRITE_BACK = 'packages/primitives/src/lib/utils/write-back.ts';
const APPLICATION_REF = "import { ApplicationRef } from '@angular/core';\nexport type A = ApplicationRef;";
const PLUGIN = 'packages/plugins/history/fixture.ts';
const LAYOUT = 'packages/layout/dagre/fixture.ts';

/** [name, file, code, rule that must fire] */
const bad = [
  ['an Angular import in the kernel', KERNEL, "import { signal } from '@angular/core';\nsignal(1);", 'wl/layers'],
  ['a DOM global in the kernel', KERNEL, 'export const width = window.innerWidth;', 'no-restricted-globals'],
  ['randomness in the kernel', KERNEL, 'export const id = Math.random();', 'no-restricted-properties'],
  ['a deep import from the kit', KIT, "export * from '@wireloom/primitives/src/lib/node';", 'wl/layers'],
  ['a relative import into another package', KIT, "export * from '../../../../primitives/src/lib/node';", 'wl/layers'],
  [
    'a relative import across entry points',
    'packages/core/background/fixture.ts',
    "export * from '../src/lib/nodes';",
    'wl/layers',
  ],
  [
    'a component with emulated encapsulation',
    KIT,
    "import { Component } from '@angular/core';\n@Component({ selector: 'wl-x', template: '' })\nexport class X {}",
    'no-restricted-syntax',
  ],
  ['an upward import', PRIM, "export * from '@wireloom/core';", 'wl/layers'],
  ['@xyflow/system in library code', PRIM, "export * from '@xyflow/system';", 'wl/layers'],
  ['d3 in an application', 'apps/examples/src/app/fixture.ts', "export * from 'd3-zoom';", 'wl/layers'],
  [
    'an implementation in a contract',
    'packages/primitives/src/lib/contracts/fixture.ts',
    "export * from '../clock';",
    'wl/layers',
  ],
  [
    'a helper in a contract',
    'packages/primitives/src/lib/contracts/fixture.ts',
    "export * from '../utils';",
    'wl/layers',
  ],
  [
    'another package in a contract',
    'packages/primitives/src/lib/contracts/fixture.ts',
    "export * from '@angular/common';",
    'wl/layers',
  ],
  [
    'the test helpers of the primitives in the kit',
    KIT,
    "export * from '../../../../primitives/src/lib/testing-internal';",
    'wl/layers',
  ],
  ['a sibling feature import', PRIM, "export * from '../drag';", 'wl/layers'],
  [
    'a class name query',
    KIT,
    "export const f = (e: Element) => e.classList.contains('selected');",
    'wl/no-dom-behaviour',
  ],
  ['a selector query', PRIM, "export const f = (e: Element) => e.closest('[data-id]');", 'wl/no-dom-behaviour'],
  [
    'an unfenced browser global',
    PRIM,
    'export const ratio = () => window.devicePixelRatio;',
    'wl/fenced-browser-globals',
  ],
  [
    'a decorator input',
    KIT,
    "import { Input } from '@angular/core';\nexport class A { @Input() value = 1; }",
    'no-restricted-syntax',
  ],
  ['NgZone', PRIM, "import { NgZone } from '@angular/core';\nexport type Z = NgZone;", 'no-restricted-imports'],
  ['zone.js', PRIM, "import 'zone.js';", 'no-restricted-imports'],
  ...[PRIM, KIT, 'packages/primitives/src/lib/utils/fixture.ts', 'packages/primitives/src/lib/state/write-back.ts'].map(
    (file) => [`ApplicationRef in ${file}`, file, APPLICATION_REF, 'no-restricted-imports'],
  ),
  [
    'NgZone in the one file that renders',
    WRITE_BACK,
    "import { NgZone } from '@angular/core';\nexport type Z = NgZone;",
    'no-restricted-imports',
  ],
  [
    'a timer outside the clock',
    PRIM,
    'export const later = (f: () => void) => setTimeout(f, 1);',
    'no-restricted-globals',
  ],
  ['raw HTML', KIT, "export const f = (e: Element) => { e.innerHTML = ''; };", 'no-restricted-syntax'],
  ['the browser API of WebMCP', WEBMCP, 'export const f = (d: any) => d.modelContext;', 'no-restricted-syntax'],
  ['the draft of WebMCP by its name', WEBMCP, "export const name = 'toolManager';", 'no-restricted-syntax'],
  [
    'the WebMCP functions of Angular',
    'apps/examples/src/app/fixture.ts',
    "export { declareExperimentalWebMcpTool } from '@angular/core';",
    'no-restricted-syntax',
  ],
  ['a class suffix', KIT, 'export class NodeComponent { readonly id = 1; }', 'no-restricted-syntax'],
  [
    'a writable injected dependency',
    KIT,
    "import { inject, ElementRef } from '@angular/core';\nexport class A { element = inject(ElementRef); }",
    'no-restricted-syntax',
  ],
  ...['kernel/src/lib/graph', 'primitives/src/lib/node', 'core/src/lib/nodes'].map((path) => [
    `a deep import of ${path} from a plugin`,
    PLUGIN,
    `export * from '@wireloom/${path}';`,
    'wl/layers',
  ]),
  ['a library by its path in a plugin', PLUGIN, "export * from '../../primitives/src/public-api';", 'wl/layers'],
  ['xyflow in a plugin', PLUGIN, "export * from '@xyflow/system';", 'wl/layers'],
  ['xyflow in a spec of a plugin', PLUGIN.replace('.ts', '.spec.ts'), "export * from '@xyflow/react';", 'wl/layers'],
  ['d3 in a plugin', PLUGIN, "export * from 'd3-shape';", 'wl/layers'],
  ['a library no manifest names in a plugin', PLUGIN, "export * from 'yjs';", 'wl/layers'],
  ['a plugin in another plugin', PLUGIN, "export * from '@wireloom/plugins/clipboard';", 'wl/layers'],
  ['a plugin in another plugin by its path', PLUGIN, "export * from '../clipboard/public-api';", 'wl/layers'],
  ['another extension that is not declared', LAYOUT, "export * from '@wireloom/compute';", 'wl/layers'],
  ['an entry point the package does not have', LAYOUT, "export * from '@wireloom/layout/src/lib';", 'wl/layers'],
  ['an extension in the kit', KIT, "export * from '@wireloom/plugins/history';", 'wl/layers'],
  [
    'a class name query in a plugin',
    PLUGIN,
    "export const f = (e: Element) => e.querySelector('.x');",
    'wl/no-dom-behaviour',
  ],
];

/** [name, file, code] that must pass without findings */
const good = [
  [
    'a browser global in a render hook',
    PRIM,
    "import { afterNextRender } from '@angular/core';\nexport const f = () => afterNextRender(() => window.focus());",
  ],
  ['xyflow in the oracle', 'tools/oracle/src/fixture.ts', "export * from '@xyflow/system';"],
  [
    'the oracle in a kernel spec',
    'packages/kernel/src/lib/graph/fixture.oracle.spec.ts',
    "export * from '@wireloom/oracle';",
  ],
  ['a contract import', PRIM, "export * from '../contracts';"],
  [
    'what a contract may import',
    'packages/primitives/src/lib/contracts/fixture.ts',
    "export { signal } from '@angular/core';\nexport * from '@wireloom/kernel';\nexport * from '../types';\nexport * from './flow-clock';",
  ],
  ['the primitives by name from the kit', KIT, "export * from '@wireloom/primitives';"],
  [
    'the test helpers of the primitives in a spec of the kit',
    'packages/core/src/lib/panel/fixture.spec.ts',
    "export * from '../../../../primitives/src/lib/testing-internal';",
  ],
  [
    'WebMCP in its binding',
    'packages/primitives/webmcp/web-mcp-binding.ts',
    'export const f = (d: { modelContext: unknown }) => d.modelContext;',
  ],
  ['ApplicationRef in the one file that renders', WRITE_BACK, APPLICATION_REF],
  [
    'the public API of the libraries in a plugin',
    PLUGIN,
    "export { signal } from '@angular/core';\nexport * from '@wireloom/kernel';\nexport * from '@wireloom/primitives/agent-tools';\nexport * from '@wireloom/core/minimap';",
  ],
  ['the contract of a package in its adapter', LAYOUT, "export * from '@wireloom/layout';"],
  [
    'test tools in a spec of a plugin',
    PLUGIN.replace('.ts', '.spec.ts'),
    "export * from 'fast-check';\nexport * from '@angular/platform-browser';\nexport * from '@wireloom/primitives/testing';",
  ],
  ['a plugin in an application', 'apps/examples/src/app/fixture.ts', "export * from '@wireloom/plugins/history';"],
  ['the kit importing a public entry', KIT, "export * from '@wireloom/primitives';"],
];

for (const [name, file, code, rule] of bad) {
  test(`fails on ${name}`, async () => {
    const [result] = await eslint.lintText(`${code}\n`, { filePath: join(root, file) });
    const fired = result.messages.map((message) => message.ruleId);
    assert.ok(fired.includes(rule), `expected ${rule}, got ${JSON.stringify(result.messages.map((m) => m.message))}`);
  });
}

for (const [name, file, code] of good) {
  test(`allows ${name}`, async () => {
    const [result] = await eslint.lintText(`${code}\n`, { filePath: join(root, file) });
    assert.deepEqual(result.messages, []);
  });
}

test('an extension imports the libraries its manifest names, as optional peers when only one of its entry points needs them', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wl-extension-'));
  try {
    mkdirSync(join(directory, 'packages/layout'), { recursive: true });
    const peerDependencies = { 'd3-force': '3', '@wireloom/compute': '1', dagre: '1' };
    const peerDependenciesMeta = { 'd3-force': { optional: true }, '@wireloom/compute': { optional: true } };
    const exports = { '.': './src/public-api.ts', './dagre': './dagre/index.ts', './*.css': './*.css' };
    const manifest = { exports, peerDependencies, peerDependenciesMeta };
    writeFileSync(join(directory, 'packages/layout/package.json'), JSON.stringify(manifest));
    mkdirSync(join(directory, 'packages/compute'));
    writeFileSync(
      join(directory, 'packages/compute/package.json'),
      JSON.stringify({
        exports: { '.': './src/public-api.ts', './*.css': './*.css' },
        peerDependencies: { yjs: '13', zod: '3' },
        peerDependenciesMeta: { zod: { optional: true } },
      }),
    );
    const linter = new Linter({ cwd: directory });
    const config = { files: ['**/*.ts'], plugins: { wl: { rules: { layers } } }, rules: { 'wl/layers': 'error' } };
    const errors = (name, code) =>
      linter
        .verify(code, [config], { filename: join(directory, `packages/${name}/src/a.ts`) })
        .map(({ messageId }) => messageId);
    const found = (source) => errors('layout', `export * from '${source}';`);
    assert.deepEqual(found('d3-force'), []);
    assert.deepEqual(found('d3-force/src/simulation'), []);
    assert.deepEqual(found('@wireloom/compute'), []);
    assert.deepEqual(found('@wireloom/compute/lib'), ['deep']);
    assert.deepEqual(found('d3-hierarchy'), ['undeclared']);
    assert.deepEqual(found('dagre'), ['required']);
    // A package with one entry point does not load without its library.
    assert.deepEqual(errors('compute', `export * from 'yjs';`), []);
    assert.deepEqual(errors('compute', `export * from 'zod';`), ['needed']);
    assert.deepEqual(errors('compute', `void import('zod');`), []);
    assert.deepEqual(errors('compute', `export * from 'lib0';`), ['undeclared']);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('a DOM type does not compile in the kernel', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wl-kernel-'));
  try {
    writeFileSync(join(directory, 'fixture.ts'), 'export const f = (element: HTMLElement) => element;\n');
    writeFileSync(
      join(directory, 'tsconfig.json'),
      JSON.stringify({
        extends: join(root, 'packages/kernel/tsconfig.lib.json'),
        compilerOptions: { rootDir: '.', noEmit: true },
        include: ['fixture.ts'],
      }),
    );
    const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
    const result = spawnSync(process.execPath, [tsc, '-p', directory], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stdout, /Cannot find name 'HTMLElement'/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the built-package check finds upstream code and ignores comments that name it', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wl-dist-'));
  try {
    writeFileSync(join(directory, 'clean.mjs'), "/* ported from '@xyflow/system' */\nexport const a = 1;\n");
    assert.deepEqual(findUpstream(directory), []);
    writeFileSync(join(directory, 'dirty.mjs'), "import { zoom } from 'd3-zoom';\n");
    writeFileSync(join(directory, 'package.json'), '{"dependencies":{"@xyflow/system":"1.0.1"}}');
    assert.equal(findUpstream(directory).length, 2);
    // An adapter of an extension package, whose d3 module the application installs.
    writeFileSync(join(directory, 'package.json'), '{"peerDependencies":{"d3-zoom":"3"}}');
    assert.equal(findUpstream(directory).length, 2);
    assert.deepEqual(findUpstream(directory, new Set(['d3-zoom'])), []);
    writeFileSync(join(directory, 'package.json'), '{"dependencies":{"d3-zoom":"3"}}');
    assert.equal(findUpstream(directory, new Set(['d3-zoom'])).length, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('a circular import is found', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wl-cycle-'));
  try {
    writeFileSync(join(directory, 'a.ts'), "import { b } from './b';\nexport const a = b;\n");
    writeFileSync(join(directory, 'b.ts'), "import { a } from './a.js';\nexport const b = a;\n");
    assert.equal(findCycle(directory)?.length, 3);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
