// Path helpers shared by the manifest modules. Ownership patterns use the tiny grammar documented in
// tools/plan/lib.mjs: an exact file path, or "<dir>/**".

/** Primary entry point sources of @angular-flow/core. */
export const CORE = 'packages/core/src/lib';

/** Sources of the examples application. */
export const EX = 'apps/examples/src/app';

/** `core('store/nodes', 'inject/nodes')` -> the two directories below CORE, recursively. */
export const core = (...dirs) => dirs.map((dir) => `${CORE}/${dir}/**`);

/** A secondary entry point of @angular-flow/core, e.g. `entry('minimap')`. */
export const entry = (name) => `packages/core/${name}/**`;

/** A group of example pages, e.g. `examples('nodes')`. */
export const examples = (group) => `${EX}/examples/${group}/**`;

/** A plugin inside @angular-flow/plugins, e.g. `plugin('history')`. */
export const plugin = (name) => `packages/plugins/${name}/**`;

/** The seven secondary entry points of @angular-flow/core. */
export const CORE_ENTRIES = [
  'background',
  'controls',
  'minimap',
  'node-resizer',
  'node-toolbar',
  'edge-toolbar',
  'testing',
];

/** Everything the serial stabilisation lane may touch (see wave 5). */
export const STABILISATION_SCOPE = [
  'packages/core/src/**',
  ...CORE_ENTRIES.map(entry),
  'packages/core/styles/**',
  'e2e/parity/**',
  `${EX}/generic-tests/**`,
  examples('parity'),
];
