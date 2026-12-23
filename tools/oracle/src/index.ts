/**
 * The differential test oracle: the pinned upstream functions, the `differential` helper and the
 * shared generators. Test code only; nothing that ships may import it.
 *
 * @packageDocumentation
 */
export * as arbitraries from './arbitraries';
export { difference } from './compare';
export { differential, verifyDifferential } from './differential';
export type { Deviation, DifferentialOptions, OracleMode } from './differential';
export * as changes from './upstream/changes';
export * as drag from './upstream/drag';
export * as edges from './upstream/edges';
export * as geometry from './upstream/geometry';
export * as graph from './upstream/graph';
export * as handle from './upstream/handle';
export * as resizer from './upstream/resizer';
export * as viewport from './upstream/viewport';
