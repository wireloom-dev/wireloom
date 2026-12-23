import type { Box, CoordinateExtent, Dimensions, NodeOrigin, Position, XYPosition } from './geometry.js';
import type { NodeHandle, NodeHandleBounds } from './handles.js';

/** CSS declarations, as a string or as an object, the way application data carries them. */
export type StyleDeclarations = string | Record<string, string | number | null | undefined>;

/** Extra attributes for the element of a node or an edge. */
export type DomAttributes = Record<string, string | number | boolean | null | undefined>;

/** The node fields that upstream declares in its framework independent package. */
export type NodeBase<
  NodeData extends Record<string, unknown> = Record<string, unknown>,
  NodeType extends string | undefined = string | undefined,
> = {
  id: string;
  position: XYPosition;
  data: NodeData;
  sourcePosition?: Position;
  targetPosition?: Position;
  hidden?: boolean;
  selected?: boolean;
  dragging?: boolean;
  draggable?: boolean;
  selectable?: boolean;
  connectable?: boolean;
  deletable?: boolean;
  dragHandle?: string;
  width?: number;
  height?: number;
  initialWidth?: number;
  initialHeight?: number;
  parentId?: string;
  zIndex?: number;
  extent?: 'parent' | CoordinateExtent | null;
  expandParent?: boolean;
  ariaLabel?: string;
  origin?: NodeOrigin;
  handles?: NodeHandle[];
  measured?: {
    width?: number;
    height?: number;
  };
  resizing?: boolean;
} & (undefined extends NodeType ? { type?: string | undefined } : { type: NodeType });

/** A node of a flow. */
export type Node<
  NodeData extends Record<string, unknown> = Record<string, unknown>,
  NodeType extends string | undefined = string | undefined,
> = NodeBase<NodeData, NodeType> & {
  style?: StyleDeclarations;
  class?: string;
  /** Alias of `class`, so data written for React Flow works unchanged. */
  className?: string;
  focusable?: boolean;
  ariaRole?: string;
  domAttributes?: DomAttributes;
};

/** The measured or declared extent of a node in absolute coordinates, `null` while unknown. */
export type NodeBounds = XYPosition & {
  width: number | null;
  height: number | null;
};

/**
 * A read-only view of a node together with its derived facts, in the upstream shape.
 * It is assembled on demand; changing it changes nothing.
 */
export type InternalNode<NodeType extends NodeBase = Node> = Readonly<Omit<NodeType, 'measured'>> & {
  readonly measured: Readonly<{ width?: number; height?: number }>;
  readonly internals: Readonly<{
    positionAbsolute: Readonly<XYPosition>;
    z: number;
    rootParentIndex?: number;
    userNode: NodeType;
    handleBounds?: Readonly<NodeHandleBounds>;
    bounds?: Readonly<NodeBounds>;
    isParent: boolean;
  }>;
};

/** The derived facts of one node as an immutable value. */
export type NodeGeometry = Readonly<{
  positionAbsolute: Readonly<XYPosition>;
  dimensions: Readonly<Dimensions>;
  bounds: Readonly<Box>;
  z: number;
  /** Whether another node names this one as its parent. */
  isParent: boolean;
  parentId?: string | undefined;
  /** The order of the root parent among all root parents, for z elevation. */
  rootParentIndex?: number | undefined;
}>;

/** The position of a toolbar or label relative to its anchor. */
export type Align = 'center' | 'start' | 'end';
