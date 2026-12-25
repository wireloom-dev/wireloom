import { InjectionToken } from '@angular/core';
import type {
  ChangeInterceptor,
  DragModifier,
  EdgePathMap,
  FlowBehavior,
  FlowCommand,
  FlowDefaults,
  FlowGuards,
  FlowMessages,
  GestureRegistration,
  IdFactory,
  KeyBinding,
  KeyBindings,
  ResizeModifier,
  SpatialIndexFactory,
} from '../types';
import type { ExtensionToken } from '../utils/extensions';

/**
 * Set by Angular, but not always before this module runs. The names of the tokens are for messages that exist in
 * development only, as those of Angular itself. The test is written out each time, or it is not left out of a build.
 */
declare const ngDevMode: unknown;

const extensionPoint = <T>(name: string): ExtensionToken<T> => new InjectionToken(name);

/** Default values for options, from `withDefaults()`. A nearer level wins option by option. */
export const FLOW_DEFAULTS: ExtensionToken<FlowDefaults> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom defaults' : '',
);

/** Gestures, from `withGestures()` and `provideFlowGesture()`. The last one with a name wins. */
export const FLOW_GESTURES: ExtensionToken<GestureRegistration> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom gestures' : '',
);

/** Commands, from `withCommands()` and `provideFlowCommand()`. The last one with an id wins. */
export const FLOW_COMMANDS: ExtensionToken<FlowCommand> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom commands' : '',
);

/** Key bindings, from `withKeymap()` and, in full, from the features of the library. A nearer level wins chord by chord. */
export const FLOW_KEY_BINDINGS: ExtensionToken<KeyBindings | readonly KeyBinding[]> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom key bindings' : '',
);

/** Guards, from `withGuards()`. All of them have to agree. */
export const FLOW_GUARDS: ExtensionToken<FlowGuards> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom guards' : '',
);

/** Change interceptors, from `withChangeInterceptors()`. They run in the order of registration. */
export const CHANGE_INTERCEPTORS: ExtensionToken<ChangeInterceptor> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom change interceptors' : '',
);

/** Drag modifiers, from `withDragModifiers()`. They run in the order of registration. */
export const DRAG_MODIFIERS: ExtensionToken<DragModifier> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom drag modifiers' : '',
);

/** Resize modifiers, from `withResizeModifiers()`. They run in the order of registration. */
export const RESIZE_MODIFIERS: ExtensionToken<ResizeModifier> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom resize modifiers' : '',
);

/** Edge types that are path functions, from `withEdgePaths()`. A nearer level wins type by type. */
export const EDGE_PATHS: ExtensionToken<EdgePathMap> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom edge paths' : '',
);

/** Labels and announcements, from `withMessages()`. A nearer level wins key by key. */
export const FLOW_MESSAGES: ExtensionToken<Partial<FlowMessages>> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom messages' : '',
);

/** Code for every node, from `provideNodeBehavior()`. */
export const NODE_BEHAVIORS: ExtensionToken<FlowBehavior> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom node behaviours' : '',
);

/** Code for every edge, from `provideEdgeBehavior()`. */
export const EDGE_BEHAVIORS: ExtensionToken<FlowBehavior> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom edge behaviours' : '',
);

/**
 * Code for every flow, from `provideFlowBehavior()`. The features of the library start here too:
 * it runs before the inputs of the flow are set, so options are read in an `effect` or a handler.
 */
export const FLOW_BEHAVIORS: ExtensionToken<FlowBehavior> = extensionPoint(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom flow behaviours' : '',
);

/** Makes ids, from `withIdFactory()`. The nearest one wins. Optional. */
export const ID_FACTORY: InjectionToken<IdFactory> = new InjectionToken<IdFactory>(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom id factory' : '',
);

/** Makes the spatial indexes, from `withSpatialIndex()`. The nearest one wins. Optional. */
export const SPATIAL_INDEX_FACTORY: InjectionToken<SpatialIndexFactory> = new InjectionToken<SpatialIndexFactory>(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom spatial index factory' : '',
);
