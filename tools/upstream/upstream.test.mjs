// The upstream tooling: `node --test "tools/upstream/*.test.mjs"`. Offline: the fetching parts run
// against a small repository with the layout of xyflow, made in a temporary directory.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { features, project, workPackages } from '../../plan/manifest.mjs';
import { extractApi } from './api.mjs';
import { checkVendored } from './check.mjs';
import { groupChanges, report } from './diff.mjs';
import { describeUnlisted, findUnlisted } from './parity.mjs';
import { cacheDirectory, git, openUpstream, root } from './repository.mjs';
import { createShims, importsOf, isShim, readShimTable } from './shims.mjs';
import { filesBelow, UPSTREAM, vendoredFiles, writeExactly } from './sync.mjs';

const SPEC = 'tests/playwright/e2e/edge.spec.ts';
const SHIM = 'packages/system/src/utils/edges/general';
const VERSIONS = { '@xyflow/system': '1.0.0', '@xyflow/react': '2.0.0', '@xyflow/svelte': '3.0.0', '@xyflow/vue': '4.0.0' };

// Every module would announce itself if anything ran it.
const TRAP = 'globalThis.upstreamWasExecuted = true;\n';

const FIXTURE = {
  LICENSE: 'MIT\r\n',
  [SPEC]: `import { test } from '@playwright/test';\r\nimport { reconnectEdge } from '../../../${SHIM}';\r\nimport { FRAMEWORK } from './constants';\n${TRAP}`,
  'tests/playwright/e2e/constants.ts': `export const FRAMEWORK = 'x';\n${TRAP}`,
  'tests/playwright/e2e/data.bin': Buffer.from([0, 255, 13, 10, 128]),
  'tests/playwright/other.ts': TRAP,
  'packages/system/package.json': '{ "name": "@xyflow/system", "version": "1.0.0" }',
  'packages/system/src/index.ts': `${TRAP}export * from './utils/edges/general';\nexport enum Position { Left = 'left' }\n`,
  [`${SHIM}.ts`]:
    'export type EdgeBase = { id: string };\nexport class NodeChangeset {}\nexport const reconnectEdge = (edge: EdgeBase) => edge;\n',
  'packages/system/src/styles/base.css': '.xy-flow { color: red }\n',
  'packages/react/package.json': '{ "name": "@xyflow/react", "version": "2.0.0" }',
  'packages/react/src/index.ts': `${TRAP}
export { default as ReactFlow } from './ReactFlow';
export { Panel, type PanelProps } from './Panel';
export * from './instance';
export { Position } from '@xyflow/system';
`,
  'packages/react/src/ReactFlow.tsx': `import { forwardRef, type HTMLAttributes, type PropsWithoutRef } from 'react';
interface Props<T = string> extends Omit<HTMLAttributes<HTMLDivElement>, 'onError'> { nodes?: T[]; onNodeClick?: () => void }
function fixed<P>(render: (props: PropsWithoutRef<P>, ref: any) => any): (props: P) => any { return forwardRef(render) as any; }
export default fixed(function Flow<T>({ nodes }: Props<T>, ref: any) { return <div ref={ref}>{nodes}</div>; });
`,
  'packages/react/src/Panel.tsx': `import { memo, type HTMLAttributes } from 'react';
export type PanelProps = HTMLAttributes<HTMLDivElement> & { position?: string };
export const Panel = memo(({ position }: PanelProps) => <div>{position}</div>);
`,
  'packages/react/src/instance.ts': `type Helpers = { getNodes: () => string[] };
export type ReactFlowInstance = Helpers & { viewportInitialized: boolean };
export const useReactFlow = (): ReactFlowInstance => null as any;
`,
  'packages/svelte/package.json': '{ "name": "@xyflow/svelte", "version": "3.0.0" }',
  'packages/svelte/src/lib/index.ts': `${TRAP}
export { default as SvelteFlow } from '#lib/SvelteFlow.svelte';
export { default as Panel } from './Panel.svelte';
export * from './useSvelteFlow.svelte.js';
`,
  'packages/svelte/src/lib/types.ts': 'export type FlowProps<T> = { nodes?: T[]; onnodeclick?: () => void };\n',
  'packages/svelte/src/lib/SvelteFlow.svelte': `<script lang="ts" module>let shared = 1;</script>
<script lang="ts" generics="NodeType extends Record<string, any> = any">
  import type { HTMLAttributes } from 'svelte/elements';
  import type { FlowProps } from '#lib/types.js';
  let { nodes, ...rest }: FlowProps<NodeType> & HTMLAttributes<HTMLDivElement> = $props();
</script>
<div {...rest}></div>
`,
  'packages/svelte/src/lib/Panel.svelte': '<script lang="ts">\n  let { position = "top", ...rest } = $props();\n</script>\n',
  'packages/svelte/src/lib/useSvelteFlow.svelte.ts': 'export function useSvelteFlow(): { getNodes: () => string[] } { return $state(null); }\n',
  'packages/vue/package.json': '{ "name": "@xyflow/vue", "version": "4.0.0" }',
  'packages/vue/src/index.ts': `${TRAP}
export { default as VueFlow } from './VueFlow.vue';
export { default as Panel } from './Panel';
export * from './types';
`,
  'packages/vue/src/types.ts': `export interface Props { nodes?: string[] }
export interface Emits { nodeClick: [event: MouseEvent] }
type On = { [key in keyof Emits as \`on\${Capitalize<key>}\`]: (handler: () => void) => void };
export type VueFlowInstance = On & { getNodes: string[] };
`,
  'packages/vue/src/VueFlow.vue': `<script lang="ts" setup>
import type { Emits, Props } from './types';
const props = withDefaults(defineProps<Props>(), {});
const emit = defineEmits<Emits>();
const model = defineModel<string[]>('viewport');
</script>
<script lang="ts">
export default { name: 'VueFlow' };
</script>
<template><div /></template>
`,
  'packages/vue/src/Panel.ts': `import { defineComponent } from 'vue';
export default defineComponent<{ position?: string }>({ props: ['position'] });
`,
};

const API = {
  '@xyflow/system': {
    exports: { EdgeBase: 'type', NodeChangeset: 'class', Position: 'enum', reconnectEdge: 'function' },
  },
  '@xyflow/react': {
    exports: {
      Panel: 'component',
      PanelProps: 'type',
      Position: 'enum',
      ReactFlow: 'component',
      ReactFlowInstance: 'type',
      useReactFlow: 'function',
    },
    flow: { component: 'ReactFlow', props: ['nodes', 'onNodeClick'] },
    components: { Panel: { props: ['position'] } },
    instance: { getNodes: 'method', viewportInitialized: 'property' },
  },
  '@xyflow/svelte': {
    exports: { Panel: 'component', SvelteFlow: 'component', useSvelteFlow: 'function' },
    flow: { component: 'SvelteFlow', props: ['nodes', 'onnodeclick'] },
    components: { Panel: { props: ['position'] } },
    instance: { getNodes: 'method' },
  },
  '@xyflow/vue': {
    exports: { Emits: 'type', Panel: 'component', Props: 'type', VueFlow: 'component', VueFlowInstance: 'type' },
    flow: { component: 'VueFlow', props: ['nodes', 'viewport'], events: ['nodeClick'] },
    components: { Panel: { props: ['position'] } },
    instance: { getNodes: 'property', onNodeClick: 'method' },
  },
};

let temporary;
let url;
let upstream;
let pin;
const commits = {};

/** Writes the files, and nothing else, as a commit with a tag. */
function commit(tag, files) {
  const work = mkdtempSync(join(temporary, 'work-'));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(work, path)), { recursive: true });
    writeFileSync(join(work, path), contents);
  }
  const run = (...args) =>
    git([`--git-dir=${url}`, '-c', 'core.autocrlf=false', '-c', 'user.name=x', '-c', 'user.email=x@x', ...args], {
      cwd: work,
    })
      .toString()
      .trim();
  run(`--work-tree=${work}`, 'add', '--all', '.');
  commits[tag] = run('commit-tree', '-m', tag, run('write-tree'));
  run('update-ref', `refs/tags/${tag}`, commits[tag]);
}

const text = (files) => new Map(Object.entries(files).filter(([path]) => path.startsWith('packages/')));
const sync = (directory) => writeExactly(directory, vendoredFiles(pin, { upstream, table: { [SHIM]: ['reconnectEdge'] } }));
const newDirectory = () => mkdtempSync(join(temporary, 'vendored-'));

before(() => {
  temporary = mkdtempSync(join(tmpdir(), 'wp004-'));
  url = join(temporary, 'origin');
  git(['init', '--quiet', url]);
  url = join(url, '.git');
  commit('pin', FIXTURE);

  const next = { ...FIXTURE };
  delete next[`${SHIM}.ts`];
  delete next['packages/react/src/Panel.tsx'];
  commit('next', {
    ...next,
    'packages/system/src/utils/edges/moved.ts': FIXTURE[`${SHIM}.ts`],
    'packages/system/src/index.ts': FIXTURE['packages/system/src/index.ts'].replace('general', 'moved'),
    'packages/system/src/styles/base.css': '.xy-flow { color: blue }\n',
    'packages/react/src/Panel/index.tsx': FIXTURE['packages/react/src/Panel.tsx'].replace('position?', 'offset?: 1; position?'),
    'packages/react/src/instance.ts': FIXTURE['packages/react/src/instance.ts'].replace('getNodes', 'getNodeList'),
    'README.md': 'new\n',
  });
  upstream = openUpstream({ url, directory: join(temporary, 'cache.git') });
  pin = { repo: 'https://example.test/x', commit: commits.pin, versions: VERSIONS, roots: project.upstream.roots };
});
after(() => {
  rmSync(temporary, { recursive: true, force: true });
  assert.equal(globalThis.upstreamWasExecuted, undefined, 'a file from the checkout was executed');
});

describe('sync', () => {
  it('copies the specs and the licence byte for byte, at the same depth, and nothing else', () => {
    const directory = newDirectory();
    sync(directory);
    const copied = Object.keys(FIXTURE).filter((path) => path === 'LICENSE' || path.includes('/e2e/'));
    for (const path of copied) assert.deepEqual(readFileSync(join(directory, path)), Buffer.from(FIXTURE[path]), path);
    assert.deepEqual(filesBelow(directory), [...copied, `${SHIM}.ts`, 'UPSTREAM.json', 'api.json'].sort());
  });

  it('changes nothing when it runs twice, and removes what is no longer upstream', () => {
    const directory = newDirectory();
    assert.equal(sync(directory).length, 7);
    assert.deepEqual(sync(directory), []);
    writeFileSync(join(directory, 'tests/playwright/e2e/old.spec.ts'), '');
    writeFileSync(join(directory, SPEC), 'edited');
    assert.deepEqual(sync(directory).sort(), [SPEC, 'tests/playwright/e2e/old.spec.ts']);
  });

  it('fails when the versions at the pin are not those of the manifest', () => {
    const wrong = { ...pin, versions: { ...VERSIONS, '@xyflow/vue': '9.9.9' } };
    assert.throws(() => vendoredFiles(wrong, { upstream }), /@xyflow\/vue is 4\.0\.0 at the pin; project\.mjs says 9\.9\.9/);
  });

  it('keeps the checkout as a bare repository outside the workspace, so no upstream file can be loaded', () => {
    const entries = readdirSync(join(temporary, 'cache.git'), { recursive: true });
    assert.deepEqual(entries.filter((name) => /\.(ts|tsx|js|mjs|json|vue|svelte)$/.test(name)), []);
    assert.ok(!cacheDirectory().startsWith(root));
    assert.throws(() => cacheDirectory({ WIRELOOM_UPSTREAM_CACHE: join(root, 'cache') }), /outside the repository/);
    assert.throws(() => cacheDirectory({ WIRELOOM_UPSTREAM_CACHE: join(temporary, 'node_modules/x') }), /modules/);
  });

  it('refuses a ref that is not one', () => {
    assert.throws(() => upstream.fetch('--upload-pack=x'), /is not a tag/);
    assert.throws(() => upstream.fetch('missing'), /no tag or branch "missing"/);
  });
});

describe('the tools of this work package', () => {
  it('import only Node, the TypeScript compiler and the workspace, never a computed path', () => {
    const directory = join(root, 'tools/upstream');
    for (const file of readdirSync(directory).filter((name) => name.endsWith('.mjs'))) {
      for (const { specifier } of importsOf(file, readFileSync(join(directory, file), 'utf8'))) {
        assert.match(specifier, /^(node:[\w/]+|typescript|\.\/[\w-]+\.mjs|\.\.\/(\.\.\/plan|plan|styles)\/[\w-]+\.mjs)$/, file);
      }
    }
  });
});

describe('import shims', () => {
  const specs = (code) => new Map([[SPEC, code]]);
  const table = { [SHIM]: ['reconnectEdge'] };

  it('re-export from the kernel exactly the names of the table, one line each', () => {
    const shims = createShims(specs(`import { reconnectEdge as r } from '../../../${SHIM}';`), table);
    assert.deepEqual([...shims], [[`${SHIM}.ts`, 'export { reconnectEdge } from "@wireloom/kernel";\n']]);
    assert.ok(isShim(shims.get(`${SHIM}.ts`)));
    assert.ok(!isShim('export const reconnectEdge = () => {};\n'));
  });

  it('cover the one import of the vendored suite that leaves the test directory', () => {
    const path = `${SHIM}.ts`;
    assert.deepEqual(readShimTable(), table);
    assert.equal(readFileSync(join(UPSTREAM, path), 'utf8'), 'export { reconnectEdge } from "@wireloom/kernel";\n');
    assert.deepEqual(filesBelow(join(UPSTREAM, 'packages')), [path.replace('packages/', '')]);
    const spec = readFileSync(join(UPSTREAM, 'tests/playwright/e2e/reconnect-edge.spec.ts'), 'utf8');
    assert.ok(importsOf('x.ts', spec).some(({ specifier }) => specifier === `../../../${SHIM}`));
  });

  it('fail for an import the table does not cover', () => {
    const rejects = (code, message) => assert.throws(() => createShims(specs(code), table), message);
    rejects("import { x } from '../../../packages/system/src/other';", /packages\/system\/src\/other/);
    rejects(`import { addEdge } from '../../../${SHIM}';`, /imports addEdge from/);
    rejects(`import * as all from '../../../${SHIM}';`, /a whole module/);
    rejects(`const all = await import('../../../${SHIM}');`, /a whole module/);
    rejects('await import(name);', /computed/);
    rejects("import React from 'react';", /imports "react"/);
    assert.equal(createShims(specs("import { test } from '@playwright/test';\nimport './utils';"), table).size, 0);
  });
});

describe('the vendored files', () => {
  const vendored = () => {
    const directory = newDirectory();
    sync(directory);
    return directory;
  };
  const check = (directory, change = {}) =>
    checkVendored({ directory, pin: { ...pin, ...change }, table: { [SHIM]: ['reconnectEdge'] } });

  it('of this repository are byte-identical to upstream at the pin of the manifest', () => {
    assert.deepEqual(checkVendored(), []);
  });

  it('pass right after a sync', () => assert.deepEqual(check(vendored()), []));

  it('fail when repository, commit or versions differ from the manifest', () => {
    const directory = vendored();
    assert.deepEqual(check(directory, { repo: 'y' }), ['UPSTREAM.json: repo differs from project.mjs']);
    assert.deepEqual(check(directory, { versions: { ...VERSIONS, '@xyflow/vue': '5.0.0' } }), [
      'UPSTREAM.json: versions differs from project.mjs',
    ]);
    assert.deepEqual(check(directory, { commit: commits.next }), [
      'UPSTREAM.json: commit differs from project.mjs',
      'api.json is not from the pin',
    ]);
  });

  it('fail when a file is edited, missing or added, and when a shim holds anything else', () => {
    const directory = vendored();
    writeFileSync(join(directory, 'tests/playwright/e2e/constants.ts'), 'edited');
    writeFileSync(join(directory, `${SHIM}.ts`), 'export const reconnectEdge = 1;\n');
    writeFileSync(join(directory, 'packages/system/src/copied.ts'), '');
    rmSync(join(directory, 'LICENSE'));
    assert.deepEqual(check(directory), [
      'LICENSE is missing',
      'tests/playwright/e2e/constants.ts is not the upstream file',
      `${SHIM}.ts is not the generated shim`,
      'packages/system/src/copied.ts does not belong here',
    ]);
  });
});

describe('the public surface', () => {
  const recorded = JSON.parse(readFileSync(join(UPSTREAM, 'api.json'), 'utf8')).packages;

  it('is exports, flow props, component props and instance members of React, Svelte and Vue sources', () => {
    assert.deepEqual(extractApi(text(FIXTURE)), { api: API, problems: [] });
  });

  it('reports what it cannot resolve instead of leaving it out', () => {
    const files = text(FIXTURE);
    files.set('packages/react/src/index.ts', "export { Missing } from './missing';\n");
    files.delete('packages/vue/src/index.ts');
    const { problems } = extractApi(files);
    assert.ok(problems.includes('@xyflow/react: cannot resolve the export Missing'));
    assert.ok(problems.includes('@xyflow/vue: there is no packages/vue/src/index.ts'));
  });

  it('is recorded for the four packages, and agrees with the flow props and the instance of the matrix', () => {
    assert.deepEqual(Object.keys(recorded), Object.keys(project.upstream.versions));
    const names = (id) => features.find((group) => group.id === id).rows.map((row) => row.upstream);
    const react = recorded['@xyflow/react'];
    assert.deepEqual(react.flow.props, names('flow-props').sort());
    assert.deepEqual(Object.keys(react.instance), names('instance').sort());
    const hooks = Object.keys(react.exports).filter((name) => /^(experimental_)?use[A-Z]/.test(name));
    assert.deepEqual(hooks, names('hooks').sort());
    assert.deepEqual(react.components.Handle.props.includes('isConnectable'), true);
    assert.deepEqual(recorded['@xyflow/svelte'].components.ViewportPortal.props, ['children', 'target']);
    assert.deepEqual(recorded['@xyflow/vue'].components.Handle.events, ['connect', 'disconnect']);
  });
});

describe('the parity check', () => {
  const group = (id, ...rows) => ({ id, rows: rows.map((upstream) => ({ upstream })) });
  const matrix = (change = {}) =>
    Object.entries({
      'flow-props': ['nodes', 'onNodeClick'],
      'flow-extras': ['vue: v-model:viewport'],
      instance: ['getNodes', 'viewportInitialized'],
      'component-props': ['Panel, Other: position'],
      ...change,
    }).map(([id, rows]) => group(id, ...rows));
  const unlisted = (change) => describeUnlisted(findUnlisted(API, matrix(change)));

  it('passes when every name has a row, however the framework spells it', () => assert.deepEqual(unlisted(), []));

  it('fails for a flow prop the matrix does not list', () => {
    assert.deepEqual(unlisted({ 'flow-props': ['nodes'] }), [
      '@xyflow/react ReactFlow: onNodeClick',
      '@xyflow/svelte SvelteFlow: onnodeclick',
      '@xyflow/vue VueFlow: nodeClick',
      '@xyflow/vue instance: onNodeClick',
    ]);
  });

  it('fails for a component prop the matrix does not list for that component', () => {
    const everywhere = ['react', 'svelte', 'vue'].map((name) => `@xyflow/${name} Panel: position`);
    assert.deepEqual(unlisted({ 'component-props': [] }), everywhere);
    assert.deepEqual(unlisted({ 'component-props': ['Other: position'] }), everywhere);
    assert.deepEqual(unlisted({ 'component-props': ['vue: Panel: position'] }), everywhere.slice(0, 2));
  });

  it('fails for an instance method the matrix does not list', () => {
    assert.deepEqual(unlisted({ instance: ['viewportInitialized', 'vue: getNodes'] }), [
      '@xyflow/react instance: getNodes',
      '@xyflow/svelte instance: getNodes',
    ]);
  });
});

describe('the diff', () => {
  const packages = [
    { id: 'WP-023', title: 'Edges', upstream: ['system:utils/edges', 'react:Panel.tsx'] },
    { id: 'WP-180', title: 'Panels', upstream: ['react:Panel'] },
    { id: 'WP-002', title: 'Styles', upstream: ['system:styles'] },
    { id: 'WP-999', title: 'Nothing changed here', upstream: ['repo:LICENSE', 'vue:types.ts'] },
  ];
  const stories = [
    { id: 'US-023-01', title: 'An edge' },
    { id: 'US-999-01', title: 'Not affected' },
  ];
  const run = (ref, check) => report(ref, { upstream, pin, packages, stories, ...(check && { check }) });

  it('reports nothing against the pin itself', () => assert.deepEqual(run('pin'), []));

  it('groups the files by work package with the stories, marks what is ported by hand, lists API changes', () => {
    let given;
    const lines = run('next', ({ upstream: directory }) => {
      given = readFileSync(join(directory, '../../../system/src/styles/base.css'), 'utf8');
      return [{ file: 'base.css', kind: 'missing', fact: 'color blue' }];
    });
    assert.deepEqual(lines.slice(1), [
      '',
      'WP-023 Edges',
      '  US-023-01 An edge',
      '  R packages/react/src/Panel.tsx -> packages/react/src/Panel/index.tsx',
      `  R ${SHIM}.ts -> packages/system/src/utils/edges/moved.ts  [port by hand]`,
      '',
      'WP-180 Panels',
      '  R packages/react/src/Panel.tsx -> packages/react/src/Panel/index.tsx',
      '',
      'WP-002 Styles',
      '  M packages/system/src/styles/base.css  [port by hand]',
      '',
      'No work package names these',
      '  A README.md',
      '  M packages/react/src/instance.ts',
      '  M packages/system/src/index.ts  [port by hand]',
      '',
      'API: 2 additions, 1 removals',
      '  + @xyflow/react: prop Panel.offset',
      '  + @xyflow/react: instance method getNodeList',
      '  - @xyflow/react: instance method getNodes',
      '',
      'Stylesheets: 1 differences with the fork (tools/styles/check-drift.mjs)',
      '  base.css: missing in the fork: color blue',
    ]);
    assert.equal(given, '.xy-flow { color: blue }\n', 'the drift check gets the stylesheets of the new commit');
  });

  it('says so when the stylesheets of the other commit cannot be read', () => {
    assert.match(run('next').at(-1), /cannot be compared/);
  });

  it('understands every upstream reference of the manifest', () => {
    const changes = [{ status: 'M', path: `${SHIM}.ts` }];
    const { groups, unassigned } = groupChanges(changes, workPackages, project.upstream.roots);
    assert.deepEqual(unassigned, []);
    assert.ok(groups.some(({ wp }) => wp.id === 'WP-023'));
    assert.ok(!groups.some(({ wp }) => wp.id === 'WP-201'));
    for (const reference of workPackages.flatMap((wp) => wp.upstream)) {
      assert.ok(Object.hasOwn(project.upstream.roots, reference.split(':')[0]), reference);
    }
  });
});
