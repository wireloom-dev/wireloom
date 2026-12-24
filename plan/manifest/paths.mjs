// Path helpers shared by the manifest modules. Ownership patterns use the tiny grammar documented in
// tools/plan/lib.mjs: an exact file path, or "<dir>/**".
//
// Three library packages, one per layer (docs/adr/0012-three-layers.md):
//   packages/kernel      @wireloom/kernel      pure TypeScript, no Angular, no DOM
//   packages/primitives  @wireloom/primitives  runtime services and headless directives
//   packages/core        @wireloom/core        the xyflow-compatible kit

/** Sources of @wireloom/kernel. */
export const KERNEL = 'packages/kernel/src/lib';

/** Sources of the primary entry point of @wireloom/primitives. */
export const PRIM = 'packages/primitives/src/lib';

/** Sources of the primary entry point of @wireloom/core (the kit). */
export const KIT = 'packages/core/src/lib';

/** Sources of the examples application. */
export const EX = 'apps/examples/src/app';

/** `kernel('graph')` -> the directory below KERNEL, recursively. */
export const kernel = (...dirs) => dirs.map((dir) => `${KERNEL}/${dir}/**`);

/** `prim('state/nodes', 'node')` -> the directories below PRIM, recursively. */
export const prim = (...dirs) => dirs.map((dir) => `${PRIM}/${dir}/**`);

/** `kit('nodes')` -> the directories below KIT, recursively. */
export const kit = (...dirs) => dirs.map((dir) => `${KIT}/${dir}/**`);

/** A secondary entry point of @wireloom/core, e.g. `entry('minimap')`. */
export const entry = (name) => `packages/core/${name}/**`;

/** A secondary entry point of @wireloom/primitives, e.g. `primEntry('testing')`. */
export const primEntry = (name) => `packages/primitives/${name}/**`;

/** A group of example pages, e.g. `examples('nodes')`. */
export const examples = (group) => `${EX}/examples/${group}/**`;

/** A plugin inside @wireloom/plugins, e.g. `plugin('history')`. */
export const plugin = (name) => `packages/plugins/${name}/**`;

/**
 * What an extension owns: its sources, its example pages with their browser test, and its page of the guide with
 * its samples. All of these are found by their place, so no shared file is edited.
 */
export const extension = (name, sources) => [
  sources,
  examples(name),
  `e2e/examples/${name}.spec.ts`,
  `docs/guides/plugins/${name}.md`,
  `apps/docs/src/samples/plugins/${name}/**`,
];

/** The seven secondary entry points of @wireloom/core. */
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
  primEntry('agent-tools'),
  primEntry('webmcp'),
  'packages/core/src/**',
  ...CORE_ENTRIES.map(entry),
  'packages/core/styles/**',
  'e2e/parity/**',
  `${EX}/generic-tests/**`,
  examples('parity'),
];
