import { InjectionToken } from '@angular/core';
import type {
  AgentToolOptions,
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
  SpatialIndexFactory,
} from '../types';
import type { ExtensionToken } from '../utils/extensions';

const extensionPoint = <T>(name: string): ExtensionToken<T> => new InjectionToken(`wireloom ${name}`);

/** Default values for options, from `withDefaults()`. A nearer level wins option by option. */
export const FLOW_DEFAULTS: ExtensionToken<FlowDefaults> = extensionPoint('defaults');

/** Gestures, from `withGestures()` and `provideFlowGesture()`. The last one with a name wins. */
export const FLOW_GESTURES: ExtensionToken<GestureRegistration> = extensionPoint('gestures');

/** Commands, from `withCommands()` and `provideFlowCommand()`. The last one with an id wins. */
export const FLOW_COMMANDS: ExtensionToken<FlowCommand> = extensionPoint('commands');

/** Key bindings, from `withKeymap()` and, in full, from the features of the library. A nearer level wins chord by chord. */
export const FLOW_KEY_BINDINGS: ExtensionToken<KeyBindings | readonly KeyBinding[]> = extensionPoint('key bindings');

/** Guards, from `withGuards()`. All of them have to agree. */
export const FLOW_GUARDS: ExtensionToken<FlowGuards> = extensionPoint('guards');

/** Change interceptors, from `withChangeInterceptors()`. They run in the order of registration. */
export const CHANGE_INTERCEPTORS: ExtensionToken<ChangeInterceptor> = extensionPoint('change interceptors');

/** Drag modifiers, from `withDragModifiers()`. They run in the order of registration. */
export const DRAG_MODIFIERS: ExtensionToken<DragModifier> = extensionPoint('drag modifiers');

/** Edge types that are path functions, from `withEdgePaths()`. A nearer level wins type by type. */
export const EDGE_PATHS: ExtensionToken<EdgePathMap> = extensionPoint('edge paths');

/** Labels and announcements, from `withMessages()`. A nearer level wins key by key. */
export const FLOW_MESSAGES: ExtensionToken<Partial<FlowMessages>> = extensionPoint('messages');

/** Code for every node, from `provideNodeBehavior()`. */
export const NODE_BEHAVIORS: ExtensionToken<FlowBehavior> = extensionPoint('node behaviours');

/** Code for every edge, from `provideEdgeBehavior()`. */
export const EDGE_BEHAVIORS: ExtensionToken<FlowBehavior> = extensionPoint('edge behaviours');

/**
 * Code for every flow, from `provideFlowBehavior()`. The features of the library start here too:
 * it runs before the inputs of the flow are set, so options are read in an `effect` or a handler.
 */
export const FLOW_BEHAVIORS: ExtensionToken<FlowBehavior> = extensionPoint('flow behaviours');

/** Makes ids, from `withIdFactory()`. The nearest one wins. Optional. */
export const ID_FACTORY: InjectionToken<IdFactory> = new InjectionToken<IdFactory>('wireloom id factory');

/** Makes the spatial indexes, from `withSpatialIndex()`. The nearest one wins. Optional. */
export const SPATIAL_INDEX_FACTORY: InjectionToken<SpatialIndexFactory> = new InjectionToken<SpatialIndexFactory>(
  'wireloom spatial index factory',
);

/** What agents may do, from `withAgentTools()`. The nearest one wins. Without it there are no tools. */
export const AGENT_TOOL_OPTIONS: InjectionToken<AgentToolOptions> = new InjectionToken<AgentToolOptions>(
  'wireloom agent tools',
);
