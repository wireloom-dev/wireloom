import type {
  Connection,
  CoordinateExtent,
  Edge,
  EdgeBase,
  ErrorCode,
  HandleType,
  InternalNode,
  Node,
  NodeBase,
  NodeChange,
  NodeConnection,
  NodeGeometry,
  NodeHandleBounds,
  NodeOrigin,
  OnError,
  Rect,
  Transform,
  XYPosition,
  ZIndexMode,
} from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-021');

type Lookup = ReadonlyMap<string, InternalNode>;

/** What the geometry of a node depends on besides the node and its parent. */
export type NodeGeometryOptions = Readonly<{
  nodeOrigin: NodeOrigin;
  nodeExtent: CoordinateExtent;
  elevateNodesOnSelect: boolean;
  zIndexMode: ZIndexMode;
  rootParentIndex?: number;
  previous?: NodeGeometry;
}>;

/** One finding of `validateGraph`. */
export type GraphIssue = Readonly<{ code: ErrorCode; ids: readonly string[] }>;

/** The derived facts of one node; returns `previous` when nothing changed. */
export const resolveNodeGeometry: (
  node: Node,
  parent: NodeGeometry | undefined,
  options: NodeGeometryOptions,
) => NodeGeometry = todo;
/** The changes that grow parents around their children. */
export const expandParents: (
  children: readonly { id: string; parentId: string; rect: Rect }[],
  lookup: Lookup,
  nodeOrigin?: NodeOrigin,
) => NodeChange[] = todo;
/** Reports what is wrong with a graph; never throws. */
export const validateGraph: (nodes: readonly Node[], edges: readonly Edge[]) => GraphIssue[] = todo;
/** The nodes with an edge into a node. */
export const getIncomers: <N extends NodeBase>(node: N | { id: string }, nodes: N[], edges: EdgeBase[]) => N[] = todo;
/** The nodes a node has an edge to. */
export const getOutgoers: <N extends NodeBase>(node: N | { id: string }, nodes: N[], edges: EdgeBase[]) => N[] = todo;
/** The edges attached to any of the nodes. */
export const getConnectedEdges: <E extends EdgeBase>(nodes: NodeBase[], edges: E[]) => E[] = todo;
/** The rectangle around nodes. */
export const getNodesBounds: <N extends NodeBase>(
  nodes: (N | InternalNode<N> | string)[],
  params?: { nodeOrigin?: NodeOrigin; nodeLookup?: ReadonlyMap<string, InternalNode<N>> },
) => Rect = todo;
/** The rectangle around the internal nodes of a lookup. */
export const getInternalNodesBounds: (lookup: Lookup, params?: { filter?: (node: InternalNode) => boolean }) => Rect =
  todo;
/** The nodes inside a screen rectangle. */
export const getNodesInside: (
  nodes: Lookup,
  rect: Rect,
  transform?: Transform,
  partially?: boolean,
  excludeNonSelectableNodes?: boolean,
) => InternalNode[] = todo;
/** What deleting the given elements removes. */
export const getElementsToRemove: <N extends Node, E extends Edge>(input: {
  nodesToRemove?: readonly { id: string }[];
  edgesToRemove?: readonly { id: string }[];
  nodes: readonly N[];
  edges: readonly E[];
}) => { nodes: N[]; edges: E[] } = todo;
/** The next position of a node, inside its extent. */
export const calculateNodePosition: (input: {
  nodeId: string;
  nextPosition: XYPosition;
  nodeLookup: Lookup;
  nodeOrigin?: NodeOrigin;
  nodeExtent?: CoordinateExtent;
  onError?: OnError;
}) => { position: XYPosition; positionAbsolute: XYPosition } = todo;
/** The extent a node may move in. */
export const getNodeExtent: (
  node: InternalNode,
  lookup: Lookup,
  nodeExtent: CoordinateExtent,
  onError?: OnError,
) => CoordinateExtent = todo;
/** Whether a value is a node. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- upstream's signature: the caller names the type
export const isNodeBase: <N extends NodeBase = Node>(value: unknown) => value is N = todo as never;
/** Whether a value is an edge. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- upstream's signature: the caller names the type
export const isEdgeBase: <E extends EdgeBase = Edge>(value: unknown) => value is E = todo as never;
/** Whether a value is an internal node. */
export const isInternalNodeBase: (value: unknown) => value is InternalNode = todo as never;
/** Upstream name of `isNodeBase`. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- upstream's signature: the caller names the type
export const isNode: <N extends NodeBase = Node>(value: unknown) => value is N = todo as never;
/** Upstream name of `isEdgeBase`. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- upstream's signature: the caller names the type
export const isEdge: <E extends EdgeBase = Edge>(value: unknown) => value is E = todo as never;
/** The ids of the children of a node. */
export const getChildIds: (parentId: string, index: ReadonlyMap<string, ReadonlySet<string>>) => string[] = todo;
/** The ids of every descendant of a node. */
export const getDescendantIds: (id: string, index: ReadonlyMap<string, ReadonlySet<string>>) => string[] = todo;
/** The ids of every ancestor of a node, nearest first. */
export const getAncestorIds: (id: string, lookup: Lookup) => string[] = todo;
/** How many ancestors a node has. */
export const getNodeDepth: (id: string, lookup: Lookup) => number = todo;
/** Whether any ancestor of a node is selected. */
export const isAncestorSelected: (id: string, lookup: Lookup) => boolean = todo;
/** The children of every parent; pass `previous` to update it. */
export const indexChildren: (
  nodes: readonly Node[],
  previous?: ReadonlyMap<string, ReadonlySet<string>>,
) => ReadonlyMap<string, ReadonlySet<string>> = todo;
/** The key of the connections of a node, of one type or one handle. */
export const getConnectionLookupKey: (
  nodeId: string,
  handleType?: HandleType | null,
  handleId?: string | null,
) => string = todo;
/** Adds and removes edges in a connection index. */
export const updateConnectionLookup: (
  lookup: Map<string, Map<string, NodeConnection>>,
  added: readonly (Connection & { id: string })[],
  removed?: readonly (Connection & { id: string })[],
) => void = todo;
/** Whether two connection maps hold the same keys. */
export const areConnectionMapsEqual: (
  a?: ReadonlyMap<string, NodeConnection>,
  b?: ReadonlyMap<string, NodeConnection>,
) => boolean = todo;
/** Calls back with the connections of `a` that `b` lacks. */
export const handleConnectionChange: (
  a: ReadonlyMap<string, NodeConnection>,
  b: ReadonlyMap<string, NodeConnection>,
  callback?: (difference: NodeConnection[]) => void,
) => void = todo;
/** Moves a node to another parent and keeps its absolute position. */
export const changeParent: <N extends Node>(node: N, parentId: string | undefined, lookup: Lookup) => N = todo;
/** Assembles the read-only internal view of a node. */
export const toInternalNode: <N extends Node>(
  node: N,
  geometry: NodeGeometry,
  handleBounds?: NodeHandleBounds,
) => InternalNode<N> = todo;
