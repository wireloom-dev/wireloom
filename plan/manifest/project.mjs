import { CORE, EX } from './paths.mjs';

/**
 * Project-level facts. Names are WORKING names until decision D1 in plan/OPEN-DECISIONS.md is
 * closed; they are referenced from here only, so a rename is a one-line change plus `plan:render`.
 */
export const project = {
  workingName: 'Angular Flow',
  npmScope: '@angular-flow',
  /** Passed to @xyflow/system as `lib`; produces the CSS class prefix `angular-flow__*`. */
  lib: 'angular',
  selectorPrefix: 'af',
  rootSelector: 'angular-flow',
  /** Lowest Angular version in the peer range (decision D8). 22.2 is the first minor that
   *  contains the SVG-namespace fix for dynamically created component hosts (reported for 22.1.4). */
  minAngular: '22.2.0',
  toolchain: {
    angular: '22.3.x',
    typescript: '~6.0 (Angular 22 requires >=6.0 <6.1; npm "latest" is 7.x and is NOT supported)',
    node: '^22.22.3 || ^24.15.0 || >=26.0.0',
    packageManager: 'pnpm 12',
    unitTests: 'Vitest 5 through @angular/build:unit-test (jsdom + browser mode)',
    e2e: 'Playwright 1.65',
    verifiedOn: '2026-12-05',
  },
  upstream: {
    repo: 'https://github.com/xyflow/xyflow',
    commit: '510a0c407862637b4ee4e8c43ef17174e770fce0',
    committed: '2026-12-02',
    license: 'MIT, Copyright (c) 2019-2025 webkid GmbH',
    versions: {
      '@xyflow/system': '1.0.1',
      '@xyflow/react': '13.0.3',
      '@xyflow/svelte': '2.0.3',
      '@xyflow/vue': '2.0.3',
    },
    /** Prefixes used by the `upstream` field of every work package. */
    roots: {
      system: 'packages/system/src',
      react: 'packages/react/src',
      svelte: 'packages/svelte/src/lib',
      vue: 'packages/vue/src',
      tests: 'tests/playwright/e2e',
      examples: 'examples',
      repo: '',
    },
  },
};

export const waves = [
  { id: 0, title: 'Foundation', goal: 'Workspace, risk spikes and frozen contracts. Nothing else starts before WP-001 merges.' },
  { id: 1, title: 'Kernel', goal: 'The signal store: options, events, change dispatch, nodes, edges, viewport.' },
  { id: 2, title: 'Core features', goal: 'Rendering, dragging, connecting, selection, keyboard, fit view, composition API.' },
  { id: 3, title: 'Additional components', goal: 'Background, Controls, MiniMap, resizer, toolbars, test harnesses.' },
  { id: 4, title: 'Proof', goal: 'SSR, performance and accessibility suites, docs, schematics, the example gallery.' },
  { id: 5, title: 'Hardening and release', goal: 'Serial stabilisation lane that turns every suite green, then 1.0.' },
  { id: 6, title: 'Beyond parity', goal: 'Plugins, layout, routing, collaboration, Canvas/WebGL renderers, WASM compute.' },
];

export const milestones = [
  {
    id: 'M0',
    title: 'Foundation',
    exit: 'An empty <angular-flow> renders in the examples app, on the server and after hydration; every contract, token and public type is frozen; every later work package has its directory and barrel.',
  },
  {
    id: 'M1',
    title: 'Walking skeleton',
    exit: 'Static graph: nodes and edges render from signals, the viewport pans and zooms, custom node and edge types work.',
  },
  {
    id: 'M2',
    title: 'Interactive core',
    exit: 'Drag, connect, reconnect, select, delete, keyboard and fit view work; the matching upstream e2e groups pass.',
  },
  {
    id: 'M3',
    title: 'Feature-complete API',
    exit: 'Composition API and all additional components are implemented; every row of plan/PARITY.md has an implementation.',
  },
  {
    id: 'M4',
    title: 'Parity proven, 1.0',
    exit: 'Whole upstream e2e suite green on Chromium, Firefox and WebKit; SSR, performance and accessibility budgets met; docs, schematics and examples published; 1.0.0 released.',
  },
  {
    id: 'M5',
    title: 'Beyond parity',
    exit: 'Extension packages released independently; each is optional and tree-shakeable.',
  },
];

/**
 * Hot shared paths. Only integrator work packages may change them; `plan:validate` rejects an agent
 * work package that owns any of them. In addition, EVERY file at the repository root is shared.
 * Anything not owned by an agent work package is integrator-owned by default; this list names the
 * files agents are most likely to want to touch, so the rule is impossible to miss.
 */
export const sharedPaths = [
  // Repository plumbing
  '.github/**',
  'tools/plan/**',
  'tools/build/**',
  'tools/lint/**',
  // The plan itself (drop directories inside it are the exception, see plan/PROTOCOL.md)
  'plan/**',
  'docs/architecture/**',
  'docs/standards/**',
  'docs/research/**',
  'docs/adr/**',
  // Contracts frozen by WP-001
  'packages/core/package.json',
  'packages/core/src/public-api.ts',
  `${CORE}/types/**`,
  `${CORE}/tokens/**`,
  `${CORE}/contracts/**`,
  `${CORE}/container/flow/**`,
  `${CORE}/utils/**`,
  `${CORE}/testing-internal/**`,
  `${CORE}/store/flow-store.ts`,
  // Application shells
  'apps/examples/src/main.ts',
  'apps/examples/src/index.html',
  'apps/examples/src/styles.css',
  `${EX}/app.ts`,
  `${EX}/app.config.ts`,
  `${EX}/app.routes.ts`,
];

export const sizes = {
  S: 'small: one focused sitting, a few hundred lines including tests',
  M: 'medium: one feature area, roughly 500-1500 lines including tests',
  L: 'large: several collaborating parts, roughly 1500-4000 lines including tests',
  XL: 'extra large: cross-cutting; integrator only',
};
