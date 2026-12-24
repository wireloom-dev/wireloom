import type { Signal } from '@angular/core';
import type {
  Edge,
  FitBoundsOptions,
  FitViewOptions,
  HandleType,
  InternalNode,
  Node,
  NodeConnection,
  Rect,
  SetCenterOptions,
  SnapGrid,
  TransactionMeta,
  Viewport,
  ViewportHelperFunctionOptions,
  XYPosition,
} from '@wireloom/kernel';
import type { FlowCommandArgs, FlowCommandId, FlowCommandResult } from './commands';
import type { MaybePromise } from './common';

/** A flow as plain data. */
export interface FlowDocument<NodeType extends Node = Node, EdgeType extends Edge = Edge> {
  /** The nodes. */
  nodes: NodeType[];
  /** The edges. */
  edges: EdgeType[];
  /** The viewport. */
  viewport: Viewport;
}

/** Elements to delete, by id or as whole objects. */
export interface DeleteElementsOptions {
  /** The nodes. Their children and their edges go with them. */
  readonly nodes?: readonly { readonly id: string }[];
  /** The edges. */
  readonly edges?: readonly { readonly id: string }[];
}

/** What a deletion removed. */
export interface DeletedElements<NodeType extends Node = Node, EdgeType extends Edge = Edge> {
  /** The nodes. */
  readonly deletedNodes: NodeType[];
  /** The edges. */
  readonly deletedEdges: EdgeType[];
}

/** Options of the functions that change an element. */
export interface UpdateOptions {
  /** Replaces the element or its data instead of merging. */
  readonly replace?: boolean;
}

/** Options of the conversion from the screen to the flow. */
export interface ScreenToFlowOptions {
  /** Snaps the result to the grid. The option of the flow by default. */
  readonly snapToGrid?: boolean;
  /** The grid. The option of the flow by default. */
  readonly snapGrid?: SnapGrid;
}

/** Which connections of a node are meant. */
export interface NodeConnectionsQuery {
  /** The node. */
  readonly nodeId: string;
  /** Only the handles of this type. */
  readonly type?: HandleType | undefined;
  /** Only the handle with this id. It needs a `type`. */
  readonly handleId?: string | null | undefined;
}

/** A list, or a function from the current list to the next one. */
export type ListUpdate<Element> = readonly Element[] | ((elements: Element[]) => readonly Element[]);

/** Fields to change, or a function from the current element to the fields to change. */
export type ElementUpdate<Element, Fields = Partial<Element>> = Fields | ((element: Element) => Fields);

/** Runs commands and says which of them can run. */
export interface FlowCommandRunner {
  /**
   * Runs a command. An id nobody registered is reported and answered with `undefined`.
   *
   * @param id - the command
   * @param args - its input, when it takes one
   * @returns what the command returns
   */
  execute<Id extends FlowCommandId>(
    id: Id,
    ...args: FlowCommandArgs<Id>
  ): MaybePromise<FlowCommandResult<Id> | undefined>;
  /**
   * Whether a command exists and can run now.
   *
   * @param id - the command
   * @returns a signal; the same one for the same id
   */
  canExecute(id: FlowCommandId): Signal<boolean>;
}

/**
 * What `injectFlow()` returns: upstream's instance methods, transactions and commands.
 *
 * Reading methods read signals: called in a `computed` or a template they are followed, called in a
 * handler they answer with the state of this moment. Each writing method is one transaction with
 * the origin `api` and is applied when it returns.
 */
export interface WireloomInstance<NodeType extends Node = Node, EdgeType extends Edge = Edge> {
  /** The id of the flow. */
  readonly id: Signal<string>;
  /** All nodes. */
  getNodes(): NodeType[];
  /**
   * Replaces the nodes. Nodes that keep their id keep their view and their measurement.
   *
   * @param nodes - the new list, or a function of the current one
   */
  setNodes(nodes: ListUpdate<NodeType>): void;
  /**
   * Adds nodes at the end.
   *
   * @param nodes - one node or several
   */
  addNodes(nodes: NodeType | readonly NodeType[]): void;
  /**
   * One node.
   *
   * @param id - its id
   */
  getNode(id: string): NodeType | undefined;
  /**
   * One node with what the flow knows about it: absolute position, size, handles.
   *
   * @param id - its id
   */
  getInternalNode(id: string): InternalNode<NodeType> | undefined;
  /**
   * Changes fields of a node.
   *
   * @param id - its id
   * @param update - the fields, or a function of the node
   * @param options - whether to replace the node
   */
  updateNode(id: string, update: ElementUpdate<NodeType>, options?: UpdateOptions): void;
  /**
   * Changes fields of the data of a node.
   *
   * @param id - its id
   * @param update - the fields, or a function of the node
   * @param options - whether to replace the data
   */
  updateNodeData(id: string, update: ElementUpdate<NodeType, Partial<NodeType['data']>>, options?: UpdateOptions): void;
  /**
   * Moves a node into another one, or out of its parent. It stays where it is on the screen.
   *
   * @param id - the node
   * @param parentId - the new parent, `null` for none
   */
  changeParent(id: string, parentId: string | null): void;
  /**
   * The rectangle around nodes.
   *
   * @param nodes - the nodes, or their ids
   */
  getNodesBounds(nodes: readonly (NodeType | InternalNode<NodeType> | string)[]): Rect;
  /** All edges. */
  getEdges(): EdgeType[];
  /**
   * Replaces the edges.
   *
   * @param edges - the new list, or a function of the current one
   */
  setEdges(edges: ListUpdate<EdgeType>): void;
  /**
   * Adds edges at the end.
   *
   * @param edges - one edge or several
   */
  addEdges(edges: EdgeType | readonly EdgeType[]): void;
  /**
   * One edge.
   *
   * @param id - its id
   */
  getEdge(id: string): EdgeType | undefined;
  /**
   * Changes fields of an edge.
   *
   * @param id - its id
   * @param update - the fields, or a function of the edge
   * @param options - whether to replace the edge
   */
  updateEdge(id: string, update: ElementUpdate<EdgeType>, options?: UpdateOptions): void;
  /**
   * Changes fields of the data of an edge.
   *
   * @param id - its id
   * @param update - the fields, or a function of the edge
   * @param options - whether to replace the data
   */
  updateEdgeData(
    id: string,
    update: ElementUpdate<EdgeType, Partial<NonNullable<EdgeType['data']>>>,
    options?: UpdateOptions,
  ): void;
  /**
   * The connections of a node or of one of its handles.
   *
   * @param query - the node and the handle
   */
  getNodeConnections(query: NodeConnectionsQuery): NodeConnection[];
  /**
   * Zooms in by one step.
   *
   * @param options - the transition
   * @returns whether the transition ran to its end
   */
  zoomIn(options?: ViewportHelperFunctionOptions): Promise<boolean>;
  /**
   * Zooms out by one step.
   *
   * @param options - the transition
   * @returns whether the transition ran to its end
   */
  zoomOut(options?: ViewportHelperFunctionOptions): Promise<boolean>;
  /**
   * Zooms to a level, around the centre.
   *
   * @param zoom - the level
   * @param options - the transition
   * @returns whether the transition ran to its end
   */
  zoomTo(zoom: number, options?: ViewportHelperFunctionOptions): Promise<boolean>;
  /** The zoom level. */
  getZoom(): number;
  /**
   * Sets the viewport.
   *
   * @param viewport - the new viewport
   * @param options - the transition
   * @returns whether the transition ran to its end
   */
  setViewport(viewport: Viewport, options?: ViewportHelperFunctionOptions): Promise<boolean>;
  /** The viewport. */
  getViewport(): Viewport;
  /**
   * Shows a point in the centre.
   *
   * @param x - the point in flow coordinates
   * @param y - the point in flow coordinates
   * @param options - the zoom level and the transition
   * @returns whether the transition ran to its end
   */
  setCenter(x: number, y: number, options?: SetCenterOptions): Promise<boolean>;
  /**
   * Shows a rectangle.
   *
   * @param bounds - the rectangle in flow coordinates
   * @param options - the padding and the transition
   * @returns whether the transition ran to its end
   */
  fitBounds(bounds: Rect, options?: FitBoundsOptions): Promise<boolean>;
  /**
   * Shows all nodes, or some.
   *
   * @param options - which nodes, the padding and the transition
   * @returns whether the viewport was set
   */
  fitView(options?: FitViewOptions<NodeType>): Promise<boolean>;
  /**
   * Turns a point of the browser window into flow coordinates.
   *
   * @param position - `clientX` and `clientY` of an event
   * @param options - the grid
   */
  screenToFlowPosition(position: XYPosition, options?: ScreenToFlowOptions): XYPosition;
  /**
   * Turns flow coordinates into a point of the browser window.
   *
   * @param position - a point in the flow
   */
  flowToScreenPosition(position: XYPosition): XYPosition;
  /** Whether the viewport is ready. */
  readonly viewportInitialized: Signal<boolean>;
  /**
   * Deletes nodes and edges, with the children and edges of the nodes. The `beforeDelete` guard is
   * asked first.
   *
   * @param elements - what to delete
   * @returns what was deleted; nothing when a guard refused
   */
  deleteElements(elements: DeleteElementsOptions): Promise<DeletedElements<NodeType, EdgeType>>;
  /**
   * The nodes a node or a rectangle overlaps.
   *
   * @param area - a node, or a rectangle in flow coordinates
   * @param partially - whether touching is enough, `true` by default
   * @param nodes - the nodes to look at, all by default
   */
  getIntersectingNodes(
    area: NodeType | { readonly id: string } | Rect,
    partially?: boolean,
    nodes?: readonly NodeType[],
  ): NodeType[];
  /**
   * Whether a node or a rectangle overlaps an area.
   *
   * @param node - a node, or a rectangle in flow coordinates
   * @param area - the area in flow coordinates
   * @param partially - whether touching is enough, `true` by default
   */
  isNodeIntersecting(node: NodeType | { readonly id: string } | Rect, area: Rect, partially?: boolean): boolean;
  /** Nodes, edges and viewport as plain data, ready to be saved. */
  toObject(): FlowDocument<NodeType, EdgeType>;
  /** The selected nodes. */
  getSelectedNodes(): NodeType[];
  /** The selected edges. */
  getSelectedEdges(): EdgeType[];
  /**
   * Allows or forbids dragging, connecting and selecting.
   *
   * @param interactive - whether the user may
   */
  setInteractive(interactive: boolean): void;
  /**
   * Groups everything `fn` writes into one transaction: one changeset, one step for undo. Reads
   * inside `fn` see the writes before them, in every state mode. When `fn` throws nothing is
   * applied.
   *
   * @param fn - writes to the flow, synchronously
   * @param meta - the origin and a label
   * @returns what `fn` returns
   */
  transact<Result>(fn: () => Result, meta?: Partial<TransactionMeta>): Result;
  /** Runs named commands. */
  readonly commands: FlowCommandRunner;
}
