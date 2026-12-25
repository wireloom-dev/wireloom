import type { EdgeChange, NodeChange } from './changes.js';
import type { Node } from './node.js';
import type { Edge } from './edge.js';

/**
 * Who asked for a transaction: a person at the canvas (`user`), application code (`api`), another
 * participant (`remote`), undo and redo (`history`), software that acts through tools (`agent`), or a plugin that
 * computes something from the rest of the state, such as the ways of edges (`derived`).
 */
export type TransactionOrigin = 'user' | 'api' | 'remote' | 'history' | 'agent' | 'derived';

/** What is known about a transaction besides its changes. */
export type TransactionMeta = Readonly<{
  origin: TransactionOrigin;
  /** A name for people and for history, such as the command that ran. */
  label?: string;
  /** The id of the gesture that produced it; frames of one gesture share it. */
  gesture?: string;
  /** Whether it is a frame of a transaction that is still running. */
  live?: boolean;
}>;

/** The changes of nodes and edges, in the order they apply. */
export type TransactionChanges<NodeType extends Node = Node, EdgeType extends Edge = Edge> = Readonly<{
  nodeChanges: readonly NodeChange<NodeType>[];
  edgeChanges: readonly EdgeChange<EdgeType>[];
  /**
   * The ids of the nodes in their new order. Present only when a write reorders nodes that stay,
   * which no change can say. Applies after `nodeChanges`, with `orderElements`.
   */
  nodeOrder?: readonly string[];
  /** The ids of the edges in their new order, as `nodeOrder`. */
  edgeOrder?: readonly string[];
}>;

/** A group of changes with their meta. Plain data. */
export type Transaction<NodeType extends Node = Node, EdgeType extends Edge = Edge> = TransactionChanges<
  NodeType,
  EdgeType
> &
  Readonly<{ meta: TransactionMeta }>;

/** A finished transaction, with the changes that undo it. */
export type CommittedTransaction<NodeType extends Node = Node, EdgeType extends Edge = Edge> = Transaction<
  NodeType,
  EdgeType
> &
  Readonly<{ inverse: TransactionChanges<NodeType, EdgeType> }>;
