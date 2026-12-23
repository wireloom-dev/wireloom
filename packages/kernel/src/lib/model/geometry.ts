/** A point, in flow or screen coordinates. */
export type XYPosition = {
  x: number;
  y: number;
};

/** A point with a stacking order. */
export type XYZPosition = XYPosition & { z: number };

/** A width and a height. */
export type Dimensions = {
  width: number;
  height: number;
};

/** A rectangle: its top left corner and its size. */
export type Rect = Dimensions & XYPosition;

/** A rectangle: its top left and bottom right corners. */
export type Box = XYPosition & {
  x2: number;
  y2: number;
};

/** `[translateX, translateY, scale]`. */
export type Transform = [number, number, number];

/** Which part of the flow is shown, and how large. */
export type Viewport = {
  x: number;
  y: number;
  zoom: number;
};

/** The top left and bottom right corners that bound nodes or the viewport. */
export type CoordinateExtent = [[number, number], [number, number]];

/** How a node is placed relative to its position: `[0, 0]` top left, `[0.5, 0.5]` centre. */
export type NodeOrigin = [number, number];

/** The cell size of the snap grid, `[x, y]`. */
export type SnapGrid = [number, number];

/** A side of a node. */
export const Position = {
  /** The left side. */
  Left: 'left',
  /** The top side. */
  Top: 'top',
  /** The right side. */
  Right: 'right',
  /** The bottom side. */
  Bottom: 'bottom',
} as const;
/** A side of a node. */
export type Position = (typeof Position)[keyof typeof Position];

/** The side opposite each side. */
export const oppositePosition: Readonly<Record<Position, Position>> = {
  [Position.Left]: Position.Right,
  [Position.Right]: Position.Left,
  [Position.Top]: Position.Bottom,
  [Position.Bottom]: Position.Top,
};
