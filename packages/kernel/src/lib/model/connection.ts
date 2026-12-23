import type { Position, XYPosition } from './geometry.js';
import type { HandleBounds, HandleType } from './handles.js';
import type { InternalNode, NodeBase } from './node.js';
import type { EdgeBase } from './edge.js';

/** The minimal description of an edge between two nodes. */
export type Connection = {
  source: string;
  target: string;
  sourceHandle: string | null;
  targetHandle: string | null;
};

/** A connection together with the id of the edge that makes it. */
export type NodeConnection = Connection & { edgeId: string };

/** Which handles may be connected. */
export const ConnectionMode = {
  /** Only a source to a target. */
  Strict: 'strict',
  /** Any handle to any other handle. */
  Loose: 'loose',
} as const;
/** Which handles may be connected. */
export type ConnectionMode = (typeof ConnectionMode)[keyof typeof ConnectionMode];

/** The handle a connection was started from. */
export type OnConnectStartParams = {
  nodeId: string | null;
  handleId: string | null;
  handleType: HandleType | null;
};

/** The connection state while nothing is being connected. */
export type NoConnection = {
  inProgress: false;
  isValid: null;
  from: null;
  fromHandle: null;
  fromPosition: null;
  fromNode: null;
  to: null;
  toHandle: null;
  toPosition: null;
  toNode: null;
  pointer: null;
};

/** The connection state while a connection is being made. `from` and `to` are flow coordinates. */
export type ConnectionInProgress<NodeType extends NodeBase = NodeBase> = {
  inProgress: true;
  /** `true` or `false` above a handle or inside the connection radius, otherwise `null`. */
  isValid: boolean | null;
  from: XYPosition;
  fromHandle: HandleBounds;
  fromPosition: Position;
  fromNode: InternalNode<NodeType>;
  to: XYPosition;
  toHandle: HandleBounds | null;
  toPosition: Position;
  toNode: InternalNode<NodeType> | null;
  /** The pointer relative to the pane, in screen coordinates. */
  pointer: XYPosition;
};

/** Everything about an ongoing connection, or the fact that there is none. */
export type ConnectionState<NodeType extends NodeBase = NodeBase> = ConnectionInProgress<NodeType> | NoConnection;

/** The connection state an end event carries. */
export type FinalConnectionState<NodeType extends NodeBase = NodeBase> =
  | (Omit<ConnectionInProgress<NodeType>, 'inProgress' | 'toPosition'> & { toPosition: Position | null })
  | Omit<NoConnection, 'inProgress'>;

/** The connection state at rest. */
export const initialConnection: Readonly<NoConnection> = {
  inProgress: false,
  isValid: null,
  from: null,
  fromHandle: null,
  fromPosition: null,
  fromNode: null,
  to: null,
  toHandle: null,
  toPosition: null,
  toNode: null,
  pointer: null,
};

/** The application's answer to "may this connection be made?". */
export type IsValidConnection<EdgeType extends EdgeBase = EdgeBase> = (edge: EdgeType | Connection) => boolean;

/** Called when an edge end has been dragged to another handle. */
export type OnReconnect<EdgeType extends EdgeBase = EdgeBase> = (oldEdge: EdgeType, newConnection: Connection) => void;
