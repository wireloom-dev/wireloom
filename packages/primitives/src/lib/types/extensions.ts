import type { OutputEmitterRef, Signal, WritableSignal } from '@angular/core';
import type {
  AriaLabelConfig,
  Edge,
  EdgePathFn,
  IsValidConnection,
  Node,
  Position,
  SpatialIndex,
  XYPosition,
} from '@wireloom/kernel';
import type { FlowToolCall } from './commands';
import type { MaybePromise } from './common';

/** Labels and announcements, by upstream's keys. */
export type FlowMessages = AriaLabelConfig;

/** Edge types that are only a path: the name of the type and its function. */
export type EdgePathMap = Readonly<Record<string, EdgePathFn>>;

/** Makes a spatial index. Called when a flow first needs one: for its nodes, for their handles and for its edges. */
export type SpatialIndexFactory = <Value>() => SpatialIndex<Value>;

/**
 * Code that runs once for each node, edge or flow, in its injection context. `inject()` reaches the
 * element, and `DestroyRef` ends with it.
 */
export type FlowBehavior = () => void;

/** What of a node and an edge an agent may see. */
export interface AgentProjection {
  /**
   * The fields of a node to show.
   *
   * @param node - the whole node
   */
  readonly node?: (node: Node) => object;
  /**
   * The fields of an edge to show.
   *
   * @param edge - the whole edge
   */
  readonly edge?: (edge: Edge) => object;
}

/** Options of `withAgentTools()`. */
export interface AgentToolOptions {
  /** The ids of the commands an agent may call. Every command that describes itself, by default. */
  readonly expose?: readonly string[];
  /** What an agent sees of the elements. The public fields and `data`, by default. */
  readonly project?: AgentProjection;
  /**
   * Asked before a consequential command runs; without a yes the call ends with `rejected`.
   * Without this function the command runs, and development mode says once that nobody is asked.
   * It runs in the injection context of the flow.
   */
  readonly confirm?: (call: FlowToolCall) => MaybePromise<boolean>;
  /** Put before the name of each tool, to tell the flows of a page apart. */
  readonly prefix?: string;
}

/**
 * Where an entity of a flow comes from. The state reads it and hands changes back; it never keeps
 * a second copy.
 */
export interface EntitySource<Element> {
  /** The element now. Its id must not change; end the source and start another one instead. */
  readonly read: Signal<Element>;
  /**
   * Takes the element after a change was applied.
   *
   * @param next - the new element
   */
  write(next: Element): void;
}

/** The array of a flow in the data-driven mode. */
export interface ArraySource<Element> {
  /** The array of the application, or `undefined` when none is bound. */
  readonly value: Signal<readonly Element[] | undefined>;
  /** The initial array, read once. */
  readonly initial: Signal<readonly Element[] | undefined>;
  /**
   * Writes the array back after changes were applied. Never called for a `controlled` flow.
   *
   * @param next - a new array; elements that did not change keep their identity
   */
  write(next: Element[]): void;
}

/** The link between an array and the state. */
export interface ArrayBinding {
  /**
   * Takes over an array that was just bound, so that the first render has it. Call it before the
   * nodes are rendered, from `ngOnChanges` or `ngDoCheck`; it does nothing for an array it knows.
   */
  sync(): void;
  /** Ends the link. The entities go with it. */
  destroy(): void;
}

/** Whether the element of a node or edge directive defines the entity or shows one that exists. */
export type EntityOrigin = 'array' | 'directive';

/** What `wlHandle` tells the flow about a handle. The functions read signals. */
export interface HandleDescriptor {
  /** The node of the handle. */
  readonly nodeId: string;
  /** The id of the handle, `null` for a handle without one. */
  readonly id: string | null;
  /** Whether edges start or end here. */
  readonly type: 'source' | 'target';
  /** The element, for its size and position. */
  readonly element: Element;
  /** The side of the node. */
  readonly position: () => Position;
  /** Whether the handle can be connected at all. */
  readonly connectable: () => boolean;
  /** Whether a connection may start here. */
  readonly connectableStart: () => boolean;
  /** Whether a connection may end here. */
  readonly connectableEnd: () => boolean;
  /** The check of this handle, asked before the one of the flow. */
  readonly isValidConnection: () => IsValidConnection<Edge> | undefined;
}

/** The fields of a node `wlNode` has inputs for, besides `id`, `position` and `selected`. */
export type NodeInputField =
  | 'type'
  | 'data'
  | 'parentId'
  | 'width'
  | 'height'
  | 'initialWidth'
  | 'initialHeight'
  | 'hidden'
  | 'draggable'
  | 'selectable'
  | 'connectable'
  | 'deletable'
  | 'focusable'
  | 'dragHandle'
  | 'extent'
  | 'expandParent'
  | 'origin'
  | 'zIndex'
  | 'sourcePosition'
  | 'targetPosition'
  | 'handles'
  | 'ariaLabel'
  | 'ariaRole';

/** The inputs and models of `wlNode`. */
export type NodeDirectiveInputs = {
  /** The id. */
  readonly id: Signal<string>;
  /** The position, two-way. */
  readonly position: WritableSignal<XYPosition>;
  /** Whether the node is selected, two-way. */
  readonly selected: WritableSignal<boolean>;
  /** Tells the application a new width, for `[(width)]`. The input follows with the next change detection. */
  readonly widthChange: Pick<OutputEmitterRef<number>, 'emit'>;
  /** Tells the application a new height, for `[(height)]`. */
  readonly heightChange: Pick<OutputEmitterRef<number>, 'emit'>;
} & { readonly [Field in NodeInputField]: Signal<Node[Field] | undefined> };

/** The fields of an edge `wlEdge` has inputs for, besides `id`, `source`, `target` and `selected`. */
export type EdgeInputField =
  | 'type'
  | 'data'
  | 'sourceHandle'
  | 'targetHandle'
  | 'hidden'
  | 'animated'
  | 'selectable'
  | 'deletable'
  | 'focusable'
  | 'reconnectable'
  | 'zIndex'
  | 'interactionWidth'
  | 'markerStart'
  | 'markerEnd'
  | 'pathOptions'
  | 'ariaLabel'
  | 'ariaRole';

/** The inputs and models of `wlEdge`. */
export type EdgeDirectiveInputs = {
  /** The id. */
  readonly id: Signal<string>;
  /** The node the edge starts at. */
  readonly source: Signal<string | undefined>;
  /** The node the edge ends at. */
  readonly target: Signal<string | undefined>;
  /** Whether the edge is selected, two-way. */
  readonly selected: WritableSignal<boolean>;
} & { readonly [Field in EdgeInputField]: Signal<Edge[Field] | undefined> };
