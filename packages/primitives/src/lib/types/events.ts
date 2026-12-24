import type {
  CommittedTransaction,
  Connection,
  Edge,
  EdgeChangeset,
  FinalConnectionState,
  HandleType,
  Node,
  NodeChangeset,
  OnConnectStartParams,
  Transaction,
  Viewport,
} from '@wireloom/kernel';
import type { WireloomInstance } from './instance';

/** Payload of the outputs about one node. */
export interface NodeEvent<NodeType extends Node = Node> {
  /** The native event. */
  readonly event: MouseEvent;
  /** The node. */
  readonly node: NodeType;
}

/** Payload of the outputs of a node drag. */
export interface NodeDragEvent<NodeType extends Node = Node> extends NodeEvent<NodeType> {
  /** Every node that is dragged, the pressed one included. */
  readonly nodes: NodeType[];
}

/** Payload of the outputs about the box around the selected nodes. */
export interface SelectionEvent<NodeType extends Node = Node> {
  /** The native event. */
  readonly event: MouseEvent;
  /** The selected nodes. */
  readonly nodes: NodeType[];
}

/** Payload of the outputs of a drag of the box around the selected nodes. */
export type SelectionDragEvent<NodeType extends Node = Node> = SelectionEvent<NodeType>;

/** Payload of the outputs about one edge. */
export interface EdgeEvent<EdgeType extends Edge = Edge> {
  /** The native event. */
  readonly event: MouseEvent;
  /** The edge. */
  readonly edge: EdgeType;
}

/** Payload of the outputs about the viewport. */
export interface MoveEvent {
  /** The native event, `null` when the program moved the viewport. */
  readonly event: MouseEvent | null;
  /** The viewport now. */
  readonly viewport: Viewport;
}

/** Payload of `(connectStart)` and `(clickConnectStart)`: the handle, and the native event. */
export interface ConnectStartEvent extends OnConnectStartParams {
  /** The native event. */
  readonly event: MouseEvent;
}

/** Payload of `(connectEnd)` and `(clickConnectEnd)`. */
export interface ConnectEndEvent<NodeType extends Node = Node> {
  /** The native event, `null` when a command gave the connection up. */
  readonly event: MouseEvent | null;
  /** The connection as it was when the user let go. */
  readonly connectionState: FinalConnectionState<NodeType>;
}

/** Payload of `(reconnect)`. */
export interface ReconnectEvent<EdgeType extends Edge = Edge> {
  /** The edge before. */
  readonly oldEdge: EdgeType;
  /** What it connects now. */
  readonly newConnection: Connection;
}

/** Payload of `(reconnectStart)`. */
export interface ReconnectStartEvent<EdgeType extends Edge = Edge> extends EdgeEvent<EdgeType> {
  /** The end of the edge that stays. */
  readonly handleType: HandleType;
}

/** Payload of `(reconnectEnd)`. */
export interface ReconnectEndEvent<NodeType extends Node = Node, EdgeType extends Edge = Edge> extends Omit<
  ReconnectStartEvent<EdgeType>,
  'event'
> {
  /** The native event, `null` when a command gave the connection up. */
  readonly event: MouseEvent | null;
  /** The connection as it was when the user let go. */
  readonly connectionState: FinalConnectionState<NodeType>;
}

/** Nodes and edges that are selected, or were deleted. */
export interface FlowSelection<NodeType extends Node = Node, EdgeType extends Edge = Edge> {
  /** The nodes. */
  readonly nodes: NodeType[];
  /** The edges. */
  readonly edges: EdgeType[];
}

/** Payload of `(flowError)`. */
export interface FlowErrorEvent {
  /** The code, the same as upstream's. */
  readonly code: string;
  /** What is wrong and how to fix it. */
  readonly message: string;
}

/** What each output of a flow carries. */
export interface FlowOutputMap<N extends Node = Node, E extends Edge = Edge> {
  /** Before changes to nodes are applied. The handler may filter, rewrite or extend them. */
  nodeChanges: NodeChangeset<N>;
  /** Before changes to edges are applied. The handler may filter, rewrite or extend them. */
  edgeChanges: EdgeChangeset<E>;
  /** When the flow meets a problem it can work around, with the code of upstream. */
  flowError: FlowErrorEvent;
  /** Once, when the flow is attached in the browser and its viewport is ready. */
  init: WireloomInstance<N, E>;
  /** Each time all nodes have been measured, again after nodes were added. */
  nodesInitialized: undefined;
  /** While the viewport moves. */
  move: MoveEvent;
  /** When the viewport starts to move. */
  moveStart: MoveEvent;
  /** When the viewport has moved. */
  moveEnd: MoveEvent;
  /** When the wheel turns over the pane. */
  paneScroll: WheelEvent | undefined;
  /** On a click on the pane. */
  paneClick: MouseEvent;
  /** When a context menu is asked for on the pane. */
  paneContextMenu: MouseEvent;
  /** When the pointer enters the pane. */
  paneMouseEnter: MouseEvent;
  /** While the pointer moves over the pane. */
  paneMouseMove: MouseEvent;
  /** When the pointer leaves the pane. */
  paneMouseLeave: MouseEvent;
  /** On a click on a node. */
  nodeClick: NodeEvent<N>;
  /** On a double click on a node. */
  nodeDoubleClick: NodeEvent<N>;
  /** When a context menu is asked for on a node. */
  nodeContextMenu: NodeEvent<N>;
  /** When the pointer enters a node. */
  nodeMouseEnter: NodeEvent<N>;
  /** While the pointer moves over a node. */
  nodeMouseMove: NodeEvent<N>;
  /** When the pointer leaves a node. */
  nodeMouseLeave: NodeEvent<N>;
  /** When the user starts to drag a node. */
  nodeDragStart: NodeDragEvent<N>;
  /** While the user drags a node. */
  nodeDrag: NodeDragEvent<N>;
  /** When the user has dragged a node. */
  nodeDragStop: NodeDragEvent<N>;
  /** When the user starts to drag the box around the selected nodes. */
  selectionDragStart: SelectionDragEvent<N>;
  /** While the user drags the box around the selected nodes. */
  selectionDrag: SelectionDragEvent<N>;
  /** When the user has dragged the box around the selected nodes. */
  selectionDragStop: SelectionDragEvent<N>;
  /** On a click on an edge. */
  edgeClick: EdgeEvent<E>;
  /** On a double click on an edge. */
  edgeDoubleClick: EdgeEvent<E>;
  /** When a context menu is asked for on an edge. */
  edgeContextMenu: EdgeEvent<E>;
  /** When the pointer enters an edge. */
  edgeMouseEnter: EdgeEvent<E>;
  /** While the pointer moves over an edge. */
  edgeMouseMove: EdgeEvent<E>;
  /** When the pointer leaves an edge. */
  edgeMouseLeave: EdgeEvent<E>;
  /** When a connection is made. In every mode but `controlled` the flow adds the edge itself. */
  connect: Connection;
  /** When the user starts to drag a connection. */
  connectStart: ConnectStartEvent;
  /** When the user lets go of a connection, valid or not. */
  connectEnd: ConnectEndEvent<N>;
  /** When a click on a handle starts a connection. */
  clickConnectStart: ConnectStartEvent;
  /** When the second click ends a connection, valid or not. */
  clickConnectEnd: ConnectEndEvent<N>;
  /** When the end of an edge is dropped on another handle. */
  reconnect: ReconnectEvent<E>;
  /** When the user starts to drag the end of an edge. */
  reconnectStart: ReconnectStartEvent<E>;
  /** When the user lets go of the end of an edge, valid or not. */
  reconnectEnd: ReconnectEndEvent<N, E>;
  /** When the selected nodes or edges change. */
  selectionChange: FlowSelection<N, E>;
  /** When the user starts to draw a selection rectangle. */
  selectionStart: MouseEvent;
  /** When the user has drawn a selection rectangle. */
  selectionEnd: MouseEvent;
  /** When a context menu is asked for on the box around the selected nodes. */
  selectionContextMenu: SelectionEvent<N>;
  /** On a click on the box around the selected nodes. */
  selectionClick: SelectionEvent<N>;
  /** After nodes were deleted by the user or `deleteElements`. */
  nodesDelete: N[];
  /** After edges were deleted by the user or `deleteElements`. */
  edgesDelete: E[];
  /** After a deletion, with everything it removed. */
  delete: FlowSelection<N, E>;
}

/** Every channel of the event hub: the outputs, and two that have no output. */
export interface FlowEventMap<N extends Node = Node, E extends Edge = Edge> extends FlowOutputMap<N, E> {
  /** After a transaction was applied, with its inverse. A drag arrives as one transaction, when it ends. */
  transaction: CommittedTransaction<N, E>;
  /** After each step of a live transaction was applied. */
  transactionFrame: Transaction<N, E>;
}

/** The name of an output. */
export type FlowOutputName = keyof FlowOutputMap;

/** The name of a channel. */
export type FlowEventName = keyof FlowEventMap;

/** Receives what a channel carries. */
export type FlowEventHandler<Payload> = (payload: Payload) => void;
