import { inject, type ProviderToken } from '@angular/core';
import { errorMessages } from '@wireloom/kernel';
import {
  ConnectionState,
  DirectiveSources,
  EdgeLayer,
  EdgesState,
  ElementRegistry,
  FitViewController,
  FlowAnnouncer,
  FlowClock,
  FlowCommands,
  FlowDeletion,
  FlowDiagnostics,
  FlowEvents,
  FlowMeasurer,
  FlowOptions,
  FlowTools,
  FlowTransactions,
  HandleRegistry,
  InputPipeline,
  InteractionState,
  Keymap,
  NodeIntersections,
  NodesState,
  PortalRegistry,
  SelectionState,
  SpatialService,
  ViewportState,
} from '../contracts';
import { FlowScope } from './flow-scope';

/** The contract behind each part of the runtime. */
export const flowContracts = {
  options: FlowOptions,
  events: FlowEvents,
  transactions: FlowTransactions,
  commands: FlowCommands,
  keymap: Keymap,
  nodes: NodesState,
  edges: EdgesState,
  viewport: ViewportState,
  connection: ConnectionState,
  selection: SelectionState,
  interaction: InteractionState,
  input: InputPipeline,
  elements: ElementRegistry,
  handles: HandleRegistry,
  clock: FlowClock,
  measurer: FlowMeasurer,
  spatial: SpatialService,
  fitView: FitViewController,
  portals: PortalRegistry,
  edgeLayer: EdgeLayer,
  announcer: FlowAnnouncer,
  diagnostics: FlowDiagnostics,
  tools: FlowTools,
  deletion: FlowDeletion,
  intersections: NodeIntersections,
  directives: DirectiveSources,
} as const;

/** The services of a flow as one object. Each is also injectable by its class. */
export interface FlowRuntime {
  /** The options. */
  readonly options: FlowOptions;
  /** The event hub. */
  readonly events: FlowEvents;
  /** The write path. */
  readonly transactions: FlowTransactions;
  /** The commands. */
  readonly commands: FlowCommands;
  /** The keys. */
  readonly keymap: Keymap;
  /** The nodes. */
  readonly nodes: NodesState;
  /** The edges. */
  readonly edges: EdgesState;
  /** The viewport. */
  readonly viewport: ViewportState;
  /** The connection the user is making. */
  readonly connection: ConnectionState;
  /** The selection. */
  readonly selection: SelectionState;
  /** What the user is doing. */
  readonly interaction: InteractionState;
  /** The input. */
  readonly input: InputPipeline;
  /** Which element is which part. */
  readonly elements: ElementRegistry;
  /** The handles on the screen. */
  readonly handles: HandleRegistry;
  /** Time. */
  readonly clock: FlowClock;
  /** Sizes from the browser. */
  readonly measurer: FlowMeasurer;
  /** What is where. */
  readonly spatial: SpatialService;
  /** Fit view. */
  readonly fitView: FitViewController;
  /** Templates in other layers. */
  readonly portals: PortalRegistry;
  /** The renderer of edges. */
  readonly edgeLayer: EdgeLayer;
  /** Announcements and labels. */
  readonly announcer: FlowAnnouncer;
  /** Errors and checks. */
  readonly diagnostics: FlowDiagnostics;
  /** What agents may do. */
  readonly tools: FlowTools;
  /** Deletion. */
  readonly deletion: FlowDeletion;
  /** Overlaps of nodes. */
  readonly intersections: NodeIntersections;
  /** Nodes and edges written in a template. */
  readonly directives: DirectiveSources;
}

/**
 * The services of the flow the caller is inside, for plugins that need more than `injectFlow()`.
 * A service is made when it is first read.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 */
export function injectFlowRuntime(): FlowRuntime {
  const scope = inject(FlowScope, { optional: true });
  if (!scope) throw new Error(errorMessages.error001());
  const runtime = {};
  for (const [name, contract] of Object.entries(flowContracts)) {
    Object.defineProperty(runtime, name, {
      enumerable: true,
      get: () => scope.injector.get(contract as ProviderToken<unknown>),
    });
  }
  return runtime as FlowRuntime;
}
