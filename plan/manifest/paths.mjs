// Path helpers shared by the manifest modules. Ownership patterns use the tiny grammar documented in
// tools/plan/lib.mjs: an exact file path, or "<dir>/**".
//
// Three library packages, one per layer (docs/adr/0012-three-layers.md):
//   packages/kernel      @angular-flow/kernel      pure TypeScript, no Angular, no DOM
//   packages/primitives  @angular-flow/primitives  runtime services and headless directives
//   packages/core        @angular-flow/core        the xyflow-compatible kit

/** Sources of @angular-flow/kernel. */
export const KERNEL = 'packages/kernel/src/lib';

/** Sources of the primary entry point of @angular-flow/primitives. */
export const PRIM = 'packages/primitives/src/lib';

/** Sources of the primary entry point of @angular-flow/core (the kit). */
export const KIT = 'packages/core/src/lib';

/** Sources of the examples application. */
export const EX = 'apps/examples/src/app';

/** `kernel('graph')` -> the directory below KERNEL, recursively. */
export const kernel = (...dirs) => dirs.map((dir) => `${KERNEL}/${dir}/**`);

/** `prim('state/nodes', 'node')` -> the directories below PRIM, recursively. */
export const prim = (...dirs) => dirs.map((dir) => `${PRIM}/${dir}/**`);

/** `kit('nodes')` -> the directories below KIT, recursively. */
export const kit = (...dirs) => dirs.map((dir) => `${KIT}/${dir}/**`);

/** A secondary entry point of @angular-flow/core, e.g. `entry('minimap')`. */
export const entry = (name) => `packages/core/${name}/**`;

/** A secondary entry point of @angular-flow/primitives, e.g. `primEntry('testing')`. */
export const primEntry = (name) => `packages/primitives/${name}/**`;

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

/** Everything the serial stabilisation lane may touch (see wave 6). */
export const STABILISATION_SCOPE = [
  'packages/kernel/src/**',
  'packages/primitives/src/**',
  primEntry('testing'),
  primEntry('styles'),
  primEntry('webmcp'),
  'packages/core/src/**',
  ...CORE_ENTRIES.map(entry),
  'packages/core/styles/**',
  'e2e/parity/**',
  `${EX}/generic-tests/**`,
  examples('parity'),
];
