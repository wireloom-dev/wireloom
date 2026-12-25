import type { Edge, Node } from '@wireloom/kernel';
import {
  CHANGE_INTERCEPTORS,
  DRAG_MODIFIERS,
  EDGE_BEHAVIORS,
  EDGE_PATHS,
  FLOW_BEHAVIORS,
  FLOW_CLOCK,
  FLOW_COMMANDS,
  FLOW_DEFAULTS,
  FLOW_GESTURES,
  FLOW_GUARDS,
  FLOW_KEY_BINDINGS,
  FLOW_MESSAGES,
  ID_FACTORY,
  NODE_BEHAVIORS,
  RESIZE_MODIFIERS,
  SPATIAL_INDEX_FACTORY,
} from '../tokens';
import type { FlowClock } from '../contracts';
import type {
  ChangeInterceptor,
  DragModifier,
  EdgePathMap,
  FlowBehavior,
  FlowCommand,
  FlowDefaults,
  FlowGestureClass,
  FlowGuards,
  FlowMessages,
  GestureRegistration,
  IdFactory,
  KeyBinding,
  KeyBindings,
  ResizeModifier,
  SpatialIndexFactory,
} from '../types';
import type { Provider } from '@angular/core';
import { provideBuiltIn, provideExtension, type ExtensionToken } from '../utils/extensions';
import type { WireloomFeature } from './feature';

const each = <T>(token: ExtensionToken<T>, values: readonly T[]): Provider[] =>
  values.flatMap((value) => provideExtension(token, () => value));

/**
 * Default values for options. An input on the flow wins over them.
 *
 * @param defaults - the options and their values
 */
export function withDefaults(defaults: FlowDefaults): WireloomFeature {
  return { providers: provideExtension(FLOW_DEFAULTS, () => defaults) };
}

/**
 * Adds, replaces or removes gestures. A gesture with the name of another one replaces it.
 *
 * @param gestures - classes of gestures, or `{ remove: name }`
 */
export function withGestures(...gestures: readonly GestureRegistration[]): WireloomFeature {
  return { providers: each(FLOW_GESTURES, gestures) };
}

/**
 * Adds one gesture, for a directive or a library that provides its own.
 *
 * @param gesture - the class of the gesture
 */
export function provideFlowGesture(gesture: FlowGestureClass): Provider[] {
  return provideExtension(FLOW_GESTURES, () => gesture);
}

/**
 * Adds commands. A command with the id of another one replaces it.
 *
 * @param commands - the commands
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- commands with different inputs share a list; each one checks its own
export function withCommands(...commands: readonly FlowCommand<any, any>[]): WireloomFeature {
  return { providers: each(FLOW_COMMANDS, commands) };
}

/**
 * Adds one command, for a directive or a library that provides its own.
 *
 * @param command - the command
 */
export function provideFlowCommand<Input, Result>(command: FlowCommand<Input, Result>): Provider[] {
  return provideExtension(FLOW_COMMANDS, () => command as FlowCommand);
}

/**
 * Binds keys to commands. A chord is written `Mod+Shift+z`; `null` removes a binding.
 *
 * @param bindings - the command for each chord
 */
export function withKeymap(bindings: KeyBindings): WireloomFeature {
  return { providers: provideExtension(FLOW_KEY_BINDINGS, () => bindings) };
}

/**
 * Adds the keys of a plugin, for a directive or a library that provides its own. `withKeymap()` wins over them
 * wherever it is provided, so the application can rebind or remove each one.
 *
 * @param bindings - the keys and their commands
 *
 * @example
 * ```ts
 * providers: [provideFlowKeys([{ keyCode: 'Mod+z', command: 'history.undo' }])]
 * ```
 */
export function provideFlowKeys(bindings: readonly KeyBinding[]): Provider[] {
  return provideBuiltIn(FLOW_KEY_BINDINGS, () => bindings);
}

/**
 * Adds guards. All guards of all levels have to agree.
 *
 * @param guards - the guards
 */
export function withGuards<NodeType extends Node = Node, EdgeType extends Edge = Edge>(
  guards: FlowGuards<NodeType, EdgeType>,
): WireloomFeature {
  return { providers: provideExtension(FLOW_GUARDS, () => guards as unknown as FlowGuards) };
}

/**
 * Adds change interceptors.
 *
 * @param interceptors - each passes the changes on with `next`
 */
export function withChangeInterceptors(...interceptors: readonly ChangeInterceptor[]): WireloomFeature {
  return { providers: each(CHANGE_INTERCEPTORS, interceptors) };
}

/**
 * Adds steps to the position pipeline of a drag, behind the grid and before the extents.
 *
 * @param modifiers - each returns the positions to use
 */
export function withDragModifiers(...modifiers: readonly DragModifier[]): WireloomFeature {
  return { providers: each(DRAG_MODIFIERS, modifiers) };
}

/**
 * Adds steps to a resize, behind the grid and before the limits of the control and the extents.
 *
 * @param modifiers - each returns the rectangle to use
 */
export function withResizeModifiers(...modifiers: readonly ResizeModifier[]): WireloomFeature {
  return { providers: each(RESIZE_MODIFIERS, modifiers) };
}

/**
 * Adds edge types that are only a path.
 *
 * @param paths - the path function for each type
 */
export function withEdgePaths(paths: EdgePathMap): WireloomFeature {
  return { providers: provideExtension(EDGE_PATHS, () => paths) };
}

/**
 * Makes the ids of new nodes and edges.
 *
 * @param factory - returns an id nobody has
 */
export function withIdFactory(factory: IdFactory): WireloomFeature {
  return { providers: [{ provide: ID_FACTORY, useValue: factory }] };
}

/**
 * Replaces labels and announcements.
 *
 * @param messages - texts by upstream's keys
 */
export function withMessages(messages: Partial<FlowMessages>): WireloomFeature {
  return { providers: provideExtension(FLOW_MESSAGES, () => messages) };
}

/**
 * Chooses the spatial index.
 *
 * @param factory - makes an index
 */
export function withSpatialIndex(factory: SpatialIndexFactory): WireloomFeature {
  return { providers: [{ provide: SPATIAL_INDEX_FACTORY, useValue: factory }] };
}

/**
 * Replaces time, for tests and recordings.
 *
 * @param clock - the clock of every flow below
 */
export function withClock(clock: FlowClock): WireloomFeature {
  return { providers: [{ provide: FLOW_CLOCK, useValue: clock }] };
}

/**
 * Runs code for every node, in its injection context.
 *
 * @param behavior - may use `inject()` and `injectNodeContext()`
 */
export function provideNodeBehavior(behavior: FlowBehavior): Provider[] {
  return provideExtension(NODE_BEHAVIORS, () => behavior);
}

/**
 * Runs code for every edge, in its injection context.
 *
 * @param behavior - may use `inject()` and `injectEdgeContext()`
 */
export function provideEdgeBehavior(behavior: FlowBehavior): Provider[] {
  return provideExtension(EDGE_BEHAVIORS, () => behavior);
}

/**
 * Runs code for every flow, in its injection context. It runs before the inputs are set.
 *
 * @param behavior - may use `inject()` and `injectFlow()`
 */
export function provideFlowBehavior(behavior: FlowBehavior): Provider[] {
  return provideExtension(FLOW_BEHAVIORS, () => behavior);
}
