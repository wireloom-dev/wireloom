import { EX, KERNEL, KIT, PRIM } from './paths.mjs';

/**
 * Project-level facts. Names are WORKING names until decision D1 in plan/OPEN-DECISIONS.md is
 * closed; they are referenced from here only, so a rename is a one-line change plus `plan:render`.
 */
export const project = {
  workingName: 'Angular Flow',
  npmScope: '@angular-flow',
  /** One package per layer (docs/adr/0012-three-layers.md). Applications install `core`. */
  packages: {
    kernel: '@angular-flow/kernel',
    primitives: '@angular-flow/primitives',
    core: '@angular-flow/core',
  },
  /** CSS class prefix of the xyflow-compatible kit: `angular-flow__*`, as upstream writes `react-flow__*`. */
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
    unitTests: 'Vitest 5 through @angular/build:unit-test (Node for the kernel, jsdom + browser mode for Angular code)',
    e2e: 'Playwright 1.65',
    verifiedOn: '2026-12-05',
  },
  /**
   * xyflow is the REFERENCE, not a dependency (docs/adr/0011-angular-native-engine.md): we port its
   * behaviour and data shapes, run its test suite against our code, and compare our pure functions
   * with its published packages inside tools/oracle. Nothing we ship imports it.
   */
  upstream: {
    repo: 'https://github.com/xyflow/xyflow',
    commit: '510a0c407862637b4ee4e8c43ef17174e770fce0',
    committed: '2026-12-02',
    license: 'MIT, Copyright (c) 2019-2025 webkid GmbH',
    role: 'reference only: behaviour, data shapes, test suite and test oracle; no runtime dependency',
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
  /** The work package that runs the vendored upstream suite. Whoever claims an upstream test depends on it. */
  parityHarness: 'WP-003',
};

export const waves = [
  {
    id: 0,
    title: 'Foundation',
    goal: 'Workspace, the kernel data model, the test oracle, risk spikes and frozen contracts. Kernel work starts as soon as WP-005 and WP-006 merge; nothing in Angular starts before WP-001 merges.',
  },
  {
    id: 1,
    title: 'Engine kernel',
    goal: 'Pure TypeScript with no Angular, no DOM and no dependency: geometry, graph, changes, edge paths, spatial index, viewport math, then the interaction sessions.',
  },
  {
    id: 2,
    title: 'Runtime',
    goal: 'The per-flow Angular services: scope, options, events, transactions and commands, entity signal stores, input pipeline, clock, measurement, viewport, spatial service.',
  },
  {
    id: 3,
    title: 'Primitives and core features',
    goal: 'One vertical slice per feature: the headless directive, the gesture, and the part of the xyflow-compatible kit that makes the upstream tests pass. Ends with the composition API, the declarative authoring mode, and the agent tools with their WebMCP adapter.',
  },
  { id: 4, title: 'Additional components', goal: 'Background, Controls, MiniMap, resizer, toolbars, test harnesses.' },
  { id: 5, title: 'Proof', goal: 'SSR, performance, accessibility and conformance suites, docs, schematics, the example gallery.' },
  { id: 6, title: 'Hardening and release', goal: 'Serial stabilisation lane that turns every suite green, then 1.0.' },
  { id: 7, title: 'Beyond parity', goal: 'Plugins, layout, routing, collaboration, agent protocol adapters (AG-UI, A2UI), Canvas/WebGL renderers, WASM compute.' },
];

export const milestones = [
  {
    id: 'M0',
    title: 'Foundation',
    exit: 'An empty <angular-flow> and an empty afFlow canvas render in the examples app, on the server and after hydration; the kernel model and every contract, token and public type are frozen; every later work package has its directory and barrel.',
  },
  {
    id: 'M1',
    title: 'Walking skeleton',
    exit: 'The kernel computes geometry, hierarchy, edge paths and viewport math and agrees with the pinned upstream in differential tests; a static graph renders from entity signals; the viewport pans and zooms through the input pipeline; custom node and edge types work.',
  },
  {
    id: 'M2',
    title: 'Interactive core',
    exit: 'Drag, connect, reconnect, select, delete, keyboard and fit view work as gestures and commands on one transaction path; the matching upstream e2e groups pass.',
  },
  {
    id: 'M3',
    title: 'Feature-complete API',
    exit: 'Composition API, declarative authoring mode, agent tools with the WebMCP adapter and all additional components are implemented; every row of plan/PARITY.md has an implementation and every story of waves 1 to 4 is met.',
  },
  {
    id: 'M4',
    title: 'Parity proven, 1.0',
    exit: 'Whole upstream e2e suite green on Chromium, Firefox and WebKit; the conformance suite agrees with the React Flow reference; SSR, performance and accessibility budgets met; docs, schematics and examples published; 1.0.0 released.',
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
  // Kernel vocabulary frozen by WP-006
  'packages/kernel/package.json',
  'packages/kernel/src/public-api.ts',
  `${KERNEL}/model/**`,
  `${KERNEL}/interaction/session/**`,
  // Contracts frozen by WP-001
  'packages/primitives/package.json',
  'packages/primitives/src/public-api.ts',
  `${PRIM}/types/**`,
  `${PRIM}/tokens/**`,
  `${PRIM}/contracts/**`,
  `${PRIM}/flow/**`,
  `${PRIM}/utils/**`,
  `${PRIM}/testing-internal/**`,
  'packages/core/package.json',
  'packages/core/src/public-api.ts',
  `${KIT}/flow/**`,
  `${KIT}/types/**`,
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
