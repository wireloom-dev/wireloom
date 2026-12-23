import type {
  Box,
  CoordinateExtent,
  Dimensions,
  InternalNode,
  NodeBase,
  NodeOrigin,
  Rect,
  SnapGrid,
  Transform,
  XYPosition,
} from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-020');

type Sized = {
  measured?: { width?: number; height?: number };
  width?: number;
  height?: number;
  initialWidth?: number;
  initialHeight?: number;
};

/** Keeps a number between two bounds. */
export const clamp: (value: number, min?: number, max?: number) => number = todo;
/** Keeps a position inside an extent. */
export const clampPosition: (
  position: XYPosition | undefined,
  extent: CoordinateExtent,
  dimensions: Partial<Dimensions>,
) => XYPosition = todo;
/** Keeps a child inside the rectangle of its parent. */
export const clampPositionToParent: <NodeType extends NodeBase>(
  position: XYPosition,
  dimensions: Dimensions,
  parent: InternalNode<NodeType>,
) => XYPosition = todo;
/** Rounds a position to the grid. */
export const snapPosition: (position: XYPosition, snapGrid?: SnapGrid) => XYPosition = todo;
/** A rectangle as two corners. */
export const rectToBox: (rect: Rect) => Box = todo;
/** Two corners as a rectangle. */
export const boxToRect: (box: Box) => Rect = todo;
/** The box around two boxes. */
export const getBoundsOfBoxes: (a: Box, b: Box) => Box = todo;
/** The rectangle around two rectangles. */
export const getBoundsOfRects: (a: Rect, b: Rect) => Rect = todo;
/** The area two rectangles share. */
export const getOverlappingArea: (a: Rect, b: Rect) => number = todo;
/** The rectangle of a node. */
export const nodeToRect: (node: NodeBase | InternalNode<NodeBase>, nodeOrigin?: NodeOrigin) => Rect = todo;
/** The box of a node. */
export const nodeToBox: (node: NodeBase | InternalNode<NodeBase>, nodeOrigin?: NodeOrigin) => Box = todo;
/** The measured, explicit or initial size of a node. */
export const getNodeDimensions: (node: Sized) => Dimensions = todo;
/** Whether a width and a height are known. */
export const nodeHasDimensions: (node: NodeBase) => boolean = todo;
/** The position of the top left corner of a node, after its origin. */
export const getNodePositionWithOrigin: (node: NodeBase, nodeOrigin?: NodeOrigin) => XYPosition = todo;
/** The absolute position of a child that is about to get a parent. */
export const evaluateAbsolutePosition: (
  position: XYPosition,
  dimensions: Partial<Dimensions> | undefined,
  parentId: string,
  nodeLookup: ReadonlyMap<string, InternalNode<NodeBase>>,
  nodeOrigin: NodeOrigin,
) => XYPosition = todo;
/** Screen coordinates to flow coordinates. */
export const pointToRendererPoint: (
  point: XYPosition,
  transform: Transform,
  snapToGrid?: boolean,
  snapGrid?: SnapGrid,
) => XYPosition = todo;
/** Flow coordinates to screen coordinates. */
export const rendererPointToPoint: (point: XYPosition, transform: Transform) => XYPosition = todo;
/** Whether a value has a position and a size. */
export const isRectObject: (value: unknown) => value is Rect = todo as never;
/** Whether a value is a finite number. */
export const isNumeric: (value: unknown) => value is number = todo as never;
/** Whether an extent is a pair of corners. */
export const isCoordinateExtent: (extent?: CoordinateExtent | 'parent' | null) => extent is CoordinateExtent =
  todo as never;
/** Whether two sets hold the same values. */
export const areSetsEqual: (a: ReadonlySet<string>, b: ReadonlySet<string>) => boolean = todo;
