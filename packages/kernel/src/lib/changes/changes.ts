import type {
  AddChange,
  DataChange,
  Dimensions,
  DimensionChange,
  Edge,
  EdgeBase,
  EdgeChange,
  Node,
  NodeBase,
  NodeChange,
  PositionChange,
  RemoveChange,
  ReplaceChange,
  SelectionChange,
  Transaction,
  TransactionChanges,
  TransactionMeta,
  UpdateChange,
  XYPosition,
} from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-022');

/** A selection change. */
export const selectionChange: (id: string, selected: boolean) => SelectionChange = todo;
/** A position change. */
export const positionChange: (id: string, position: XYPosition) => PositionChange = todo;
/** A dimension change. */
export const dimensionChange: (id: string, dimensions: Dimensions) => DimensionChange = todo;
/** A remove change. */
export const removeChange: (id: string) => RemoveChange = todo;
/** An add change. */
export const addChange: <T extends { id: string }>(item: T) => AddChange<T> = todo;
/** A replace change. */
export const replaceChange: <T extends { id: string }>(item: T) => ReplaceChange<T> = todo;
/** A partial update. */
export const updateChange: <T extends { id: string }>(id: string, item: Partial<T>) => UpdateChange<T> = todo;
/** A change of `data`. */
export const dataChange: <Data = Record<string, unknown>>(
  id: string,
  data: Partial<Data>,
  replace?: boolean,
) => DataChange<Data> = todo;
/** The changes that make exactly `selectedIds` selected. */
export const getSelectionChanges: (
  items: ReadonlyMap<string, { id: string; selected?: boolean }>,
  selectedIds?: ReadonlySet<string>,
) => SelectionChange[] = todo;
/** The changes that deselect `deselectedIds`, or everything when it is `null`. */
export const getDeselectionChanges: (
  items: ReadonlyMap<string, { id: string; selected?: boolean }>,
  deselectedIds?: ReadonlySet<string> | null,
) => SelectionChange[] = todo;

/** The changes of nodes, as `(nodeChanges)` carries them. */
export class NodeChangeset<NodeType extends NodeBase = Node> {
  /** Adds changes. */
  readonly add: (change: NodeChange<NodeType> | NodeChange<NodeType>[]) => void = todo;
  /** Removes one change. */
  readonly remove: (change: NodeChange<NodeType>) => void = todo;
  /** The changes of one node. */
  readonly getForNode: (nodeId: string) => NodeChange<NodeType>[] = todo;
  /** Drops the changes of one node. */
  readonly removeForNode: (nodeId: string) => void = todo;
  /** Drops every change. */
  readonly clear: () => void = todo;
  /** Whether there is no change. */
  readonly isEmpty: () => boolean = todo;
  /** Every change. */
  readonly [Symbol.iterator]: () => Iterator<NodeChange<NodeType>> = todo;
  /** The changes of one type. */
  readonly getByType: <T extends NodeChange['type']>(type: T) => Extract<NodeChange<NodeType>, { type: T }>[] = todo;
  /** The nodes being added. */
  readonly getNewNodes: () => NodeType[] = todo;
  /** Every change as an array. */
  readonly toArray: () => NodeChange<NodeType>[] = todo;
  /** The nodes after the changes. */
  readonly applyTo: (nodes: NodeType[]) => NodeType[] = todo;
}

/** The changes of edges, as `(edgeChanges)` carries them. */
export class EdgeChangeset<EdgeType extends EdgeBase = Edge> {
  /** Adds changes. */
  readonly add: (change: EdgeChange<EdgeType> | EdgeChange<EdgeType>[]) => void = todo;
  /** Removes one change. */
  readonly remove: (change: EdgeChange<EdgeType>) => void = todo;
  /** The changes of one edge. */
  readonly getForEdge: (edgeId: string) => EdgeChange<EdgeType>[] = todo;
  /** Drops the changes of one edge. */
  readonly removeForEdge: (edgeId: string) => void = todo;
  /** Drops every change. */
  readonly clear: () => void = todo;
  /** Whether there is no change. */
  readonly isEmpty: () => boolean = todo;
  /** Every change. */
  readonly [Symbol.iterator]: () => Iterator<EdgeChange<EdgeType>> = todo;
  /** The changes of one type. */
  readonly getByType: <T extends EdgeChange['type']>(type: T) => Extract<EdgeChange<EdgeType>, { type: T }>[] = todo;
  /** The edges being added. */
  readonly getNewEdges: () => EdgeType[] = todo;
  /** Every change as an array. */
  readonly toArray: () => EdgeChange<EdgeType>[] = todo;
  /** The edges after the changes. */
  readonly applyTo: (edges: EdgeType[]) => EdgeType[] = todo;
}

/** The nodes after the changes. */
export const applyNodeChanges: <N extends NodeBase>(nodes: N[], changes: Iterable<NodeChange<N>>) => N[] = todo;
/** The edges after the changes. */
export const applyEdgeChanges: <E extends EdgeBase>(edges: E[], changes: Iterable<EdgeChange<E>>) => E[] = todo;
/** Applies changes to keyed entities, touching only those the changes name. */
export const applyChangesToMap: <T extends { id: string }>(
  entities: Map<string, T>,
  changes: readonly (NodeChange | EdgeChange)[],
) => void = todo;
/** The changes that undo `changes`, given the elements before they were applied. */
export const invert: (
  changes: readonly (NodeChange | EdgeChange)[],
  before: readonly (Node | Edge)[],
) => (NodeChange | EdgeChange)[] = todo;
/** A transaction from changes and meta. */
export const createTransaction: <N extends Node, E extends Edge>(
  meta: TransactionMeta,
  changes: Partial<TransactionChanges<N, E>>,
) => Transaction<N, E> = todo;
/** One transaction with the changes of several, in order. */
export const mergeTransactions: <N extends Node, E extends Edge>(
  transactions: readonly Transaction<N, E>[],
) => Transaction<N, E> = todo;
/** Collapses the frames of a live transaction to one change per element and field. */
export const coalesce: <N extends Node, E extends Edge>(transaction: Transaction<N, E>) => Transaction<N, E> = todo;
