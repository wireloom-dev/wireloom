import type { Connection, Edge, IsValidConnection, Node, TransactionChanges, TransactionMeta } from '@wireloom/kernel';
import type { MaybePromise } from './common';

export type { DragModifier, EdgePathFn, ResizeModifier } from '@wireloom/kernel';

/**
 * Asked before a new edge is added. `true` accepts, `false`, `null` or nothing refuses, and an edge
 * or a connection is added instead of the proposed one.
 */
export type BeforeConnect<EdgeType extends Edge = Edge> = (
  connection: Connection,
) => MaybePromise<EdgeType | Connection | boolean | null | undefined>;

/**
 * Asked before an edge is moved to another handle. `true` accepts, `false`, `null` or nothing
 * refuses, and an edge is used instead of the proposed one.
 */
export type BeforeReconnect<EdgeType extends Edge = Edge> = (
  newEdge: EdgeType,
  oldEdge: EdgeType,
) => MaybePromise<EdgeType | boolean | null | undefined>;

/** Nodes and edges, as whole objects. */
export interface FlowElements<NodeType extends Node = Node, EdgeType extends Edge = Edge> {
  /** The nodes. */
  nodes: NodeType[];
  /** The edges. */
  edges: EdgeType[];
}

/**
 * Asked before nodes and edges are deleted. `true` accepts, `false` refuses, and a smaller set is
 * deleted instead of the proposed one.
 */
export type OnBeforeDelete<NodeType extends Node = Node, EdgeType extends Edge = Edge> = (
  elements: FlowElements<NodeType, EdgeType>,
) => MaybePromise<boolean | FlowElements<NodeType, EdgeType>>;

/**
 * Functions that answer whether the user may do something. They run in the injection context of the
 * flow, so they may `inject()` before their first `await`. When several are registered, for
 * example by the application, a route and an input, all of them have to agree.
 */
export interface FlowGuards<NodeType extends Node = Node, EdgeType extends Edge = Edge> {
  /** Whether a connection may be made. Asked while the pointer moves, so it is synchronous. */
  readonly canConnect?: IsValidConnection<EdgeType>;
  /** Asked before an edge is added. */
  readonly beforeConnect?: BeforeConnect<EdgeType>;
  /** Asked before an edge is moved to another handle. */
  readonly beforeReconnect?: BeforeReconnect<EdgeType>;
  /** Asked before anything is deleted. */
  readonly beforeDelete?: OnBeforeDelete<NodeType, EdgeType>;
}

/**
 * Sees every transaction before the application does. Call `next` with the changes to go on with:
 * the same ones, others, more or fewer. Not calling `next` drops the transaction.
 *
 * It runs in the injection context of the flow, synchronously, also for each frame of a live
 * transaction.
 *
 * @example
 * ```ts
 * const noDeletes: ChangeInterceptor = (changes, next) =>
 *   next({ ...changes, nodeChanges: changes.nodeChanges.filter((change) => change.type !== 'remove') });
 * ```
 */
export type ChangeInterceptor<NodeType extends Node = Node, EdgeType extends Edge = Edge> = (
  changes: TransactionChanges<NodeType, EdgeType>,
  next: (changes: TransactionChanges<NodeType, EdgeType>) => void,
  meta: TransactionMeta,
) => void;

/** Makes the id of a node or an edge that comes without one. */
export type IdFactory = (kind: 'node' | 'edge', element: object) => string;
