import type { Dimensions, XYPosition } from './geometry.js';
import type { NodeBase, Node } from './node.js';
import type { EdgeBase, Edge } from './edge.js';

/** A node was measured or resized. */
export type DimensionChange = {
  id: string;
  type: 'dimensions';
  dimensions?: Dimensions;
  resizing?: boolean;
  /** Also set `width` and `height` of the node, not only the measured size. */
  setAttributes?: boolean | 'width' | 'height';
};

/** A node was moved. */
export type PositionChange = {
  id: string;
  type: 'position';
  position?: XYPosition;
  positionAbsolute?: XYPosition;
  dragging?: boolean;
};

/** A node or an edge was selected or deselected. */
export type SelectionChange = {
  id: string;
  type: 'select';
  selected: boolean;
};

/** A node or an edge was removed. */
export type RemoveChange = {
  id: string;
  type: 'remove';
};

/** A node or an edge was added. */
export type AddChange<NodeOrEdge> = {
  id: string;
  item: NodeOrEdge;
  type: 'add';
  index?: number;
};

/** A node or an edge was replaced. */
export type ReplaceChange<NodeOrEdge> = {
  id: string;
  item: NodeOrEdge;
  type: 'replace';
};

/** Some fields of a node or an edge were changed. */
export type UpdateChange<NodeOrEdge> = {
  id: string;
  item: Partial<NodeOrEdge>;
  type: 'update';
  /**
   * Fields to take away again. Upstream has no such change; an inverse needs it to undo a write to a
   * field that was absent without touching the rest of the element.
   */
  unset?: readonly string[];
};

/** The `data` of a node or an edge was merged, or replaced when `replace` is true. */
export type DataChange<Data = Record<string, unknown>> =
  | { id: string; type: 'data'; data: Partial<Data>; replace?: false }
  | { id: string; type: 'data'; data: Data; replace: true };

/** Any change of a node. */
export type NodeChange<NodeType extends NodeBase = Node> =
  | DimensionChange
  | PositionChange
  | SelectionChange
  | RemoveChange
  | AddChange<NodeType>
  | ReplaceChange<NodeType>
  | UpdateChange<NodeType>
  | DataChange<NodeType['data']>;

/** Any change of an edge. */
export type EdgeChange<EdgeType extends EdgeBase = Edge> =
  | SelectionChange
  | RemoveChange
  | AddChange<EdgeType>
  | ReplaceChange<EdgeType>
  | UpdateChange<EdgeType>
  | DataChange<NonNullable<EdgeType['data']>>;
