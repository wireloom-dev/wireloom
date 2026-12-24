// The public API of @wireloom/core. This file only re-exports the barrel of each directory: a new
// public symbol goes into the barrel of the work package that owns the directory.
//
// An application installs one package, so the kit hands on the kernel and the primitives.
export * from '@wireloom/kernel';
export * from '@wireloom/primitives';
// Four names exist in both. The type of a connection is upstream's `ConnectionState`; the samples are
// the ones a gesture sees.
export type { ConnectionState } from '@wireloom/kernel';
export type { KeySample, PointerSample, WheelSample } from '@wireloom/primitives';

export * from './lib/types';
export * from './lib/flow';
export * from './lib/viewport';
export * from './lib/pane';
export * from './lib/nodes';
export * from './lib/edges';
export * from './lib/connection-line';
export * from './lib/portals';
export * from './lib/handle';
export * from './lib/reconnect';
export * from './lib/selection';
export * from './lib/panel';
export * from './lib/attribution';
export * from './lib/color-mode';
export * from './lib/a11y';
