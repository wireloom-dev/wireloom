import { Position, type HandleType, type NodeHandle, type Rect, type XYPosition } from '@wireloom/kernel';

/*
 * The outlines of the shapes, as functions of a width and a height. The picture, the places of the handles and the box
 * of the text all come from here, so they cannot drift apart.
 */

/** The node types of this plugin. */
export type ShapeType =
  | 'rectangle'
  | 'rounded'
  | 'ellipse'
  | 'diamond'
  | 'hexagon'
  | 'parallelogram'
  | 'cylinder'
  | 'stadium'
  | 'triangle'
  | 'note'
  | 'annotation'
  | 'text';

/** A handle of a shape: a point on its outline, relative to the node. */
export interface ShapeAnchor extends XYPosition {
  /** The side, which is the `position` and the id of the handle. */
  readonly side: Position;
  /** Whether edges start or end there. */
  readonly type: HandleType;
}

/** What a shape of one size is made of. */
export interface ShapeOutline {
  /** The outline as the `d` of a path, empty for a shape without one. It uses `M`, `L`, `A` and `Z` only. */
  readonly path: string;
  /** Lines inside the outline that are drawn and not filled, such as the fold of a note. */
  readonly detail: string;
  /** Whether the outline encloses an area that is filled. */
  readonly closed: boolean;
  /** Where the handles are. */
  readonly handles: readonly ShapeAnchor[];
  /** Where the text goes. */
  readonly textBox: Rect;
}

/** The size of a shape whose node states none. */
export interface ShapeSize {
  readonly width: number;
  readonly height: number;
}

interface Drawing {
  readonly path: string;
  readonly detail?: string;
  readonly closed?: boolean;
  /** The handles that are not in the middle of their side of the box; `null` takes one away. */
  readonly at?: Partial<Record<Position, XYPosition | null>>;
  /** The box of the text. */
  readonly text: Rect;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;
const point = (x: number, y: number): string => `${String(round(x))} ${String(round(y))}`;
const polygon = (...points: readonly (readonly [number, number])[]): string =>
  `M ${points.map(([x, y]) => point(x, y)).join(' L ')} Z`;
/** An arc of less than or half an ellipse, clockwise. */
const arc = (rx: number, ry: number, x: number, y: number): string => `A ${point(rx, ry)} 0 0 1 ${point(x, y)}`;

/** The box without an inset at each side. It never gets a negative size. */
function inset(x: number, y: number, width: number, height: number, by = 0): Rect {
  const side = Math.min(by, width / 2);
  const top = Math.min(by, height / 2);
  return {
    x: round(x + side),
    y: round(y + top),
    width: round(Math.max(width - 2 * side, 0)),
    height: round(Math.max(height - 2 * top, 0)),
  };
}

const roundedRect = (w: number, h: number, r: number): string =>
  `M ${point(r, 0)} L ${point(w - r, 0)} ${arc(r, r, w, r)} L ${point(w, h - r)} ${arc(r, r, w - r, h)} ` +
  `L ${point(r, h)} ${arc(r, r, 0, h - r)} L ${point(0, r)} ${arc(r, r, r, 0)} Z`;

/** The corner of a shape that is cut or slanted: a quarter of the width, at most half the height. */
const slant = (w: number, h: number): number => Math.min(w / 4, h / 2);

const drawings: Readonly<Record<ShapeType, (w: number, h: number) => Drawing>> = {
  rectangle: (w, h) => ({ path: polygon([0, 0], [w, 0], [w, h], [0, h]), text: inset(0, 0, w, h, 6) }),
  rounded: (w, h) => ({ path: roundedRect(w, h, Math.min(12, w / 2, h / 2)), text: inset(0, 0, w, h, 6) }),
  stadium: (w, h) => {
    const r = Math.min(w, h) / 2;
    return { path: roundedRect(w, h, r), text: inset(r / 2, 0, w - r, h, 4) };
  },
  ellipse: (w, h) => ({
    path: `M ${point(0, h / 2)} ${arc(w / 2, h / 2, w, h / 2)} ${arc(w / 2, h / 2, 0, h / 2)} Z`,
    // The largest box inside an ellipse.
    text: inset(w * 0.146, h * 0.146, w * 0.708, h * 0.708),
  }),
  diamond: (w, h) => ({
    path: polygon([w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]),
    text: inset(w / 4, h / 4, w / 2, h / 2),
  }),
  hexagon: (w, h) => {
    const s = slant(w, h);
    return {
      path: polygon([s, 0], [w - s, 0], [w, h / 2], [w - s, h], [s, h], [0, h / 2]),
      text: inset(s, 0, w - 2 * s, h, 4),
    };
  },
  parallelogram: (w, h) => {
    const s = slant(w, h);
    return {
      path: polygon([s, 0], [w, 0], [w - s, h], [0, h]),
      at: {
        [Position.Top]: { x: (w + s) / 2, y: 0 },
        [Position.Right]: { x: w - s / 2, y: h / 2 },
        [Position.Bottom]: { x: (w - s) / 2, y: h },
        [Position.Left]: { x: s / 2, y: h / 2 },
      },
      text: inset(s, 0, w - 2 * s, h, 4),
    };
  },
  cylinder: (w, h) => {
    const ry = Math.min(14, h / 6, w / 4);
    return {
      // The lid, and the body below it.
      path:
        `M ${point(0, ry)} ${arc(w / 2, ry, w, ry)} ${arc(w / 2, ry, 0, ry)} Z ` +
        `M ${point(w, ry)} L ${point(w, h - ry)} ${arc(w / 2, ry, 0, h - ry)} L ${point(0, ry)}`,
      text: inset(0, 2 * ry, w, h - 3 * ry, 4),
    };
  },
  triangle: (w, h) => ({
    path: polygon([w / 2, 0], [w, h], [0, h]),
    at: { [Position.Right]: { x: (w * 3) / 4, y: h / 2 }, [Position.Left]: { x: w / 4, y: h / 2 } },
    text: inset(w / 4, h / 2, w / 2, h / 2, 2),
  }),
  note: (w, h) => {
    const fold = Math.min(16, w / 3, h / 3);
    return {
      path: polygon([0, 0], [w - fold, 0], [w, fold], [w, h], [0, h]),
      detail: `M ${point(w - fold, 0)} L ${point(w - fold, fold)} L ${point(w, fold)}`,
      text: inset(0, fold / 2, w, h - fold / 2, 6),
    };
  },
  annotation: (w, h) => {
    const tick = Math.min(8, w);
    return {
      path: `M ${point(tick, 0)} L ${point(0, 0)} L ${point(0, h)} L ${point(tick, h)}`,
      closed: false,
      at: { [Position.Top]: null, [Position.Right]: null, [Position.Bottom]: null },
      text: inset(tick, 0, w - tick, h, 2),
    };
  },
  text: (w, h) => ({
    path: '',
    closed: false,
    at: { [Position.Top]: null, [Position.Right]: null, [Position.Bottom]: null, [Position.Left]: null },
    text: inset(0, 0, w, h, 2),
  }),
};

const sizes: Partial<Record<ShapeType, ShapeSize>> = {
  note: { width: 150, height: 100 },
  annotation: { width: 150, height: 50 },
  text: { width: 150, height: 40 },
};

/** Every type, for the node types of the flow. */
export const shapeTypes = Object.keys(drawings) as readonly ShapeType[];

const isShapeType = (type: string): type is ShapeType => Object.hasOwn(drawings, type);

/** The type of a node as a shape. A type of the application's own that uses the component is a rectangle. */
export const toShapeType = (type: string): ShapeType => (isShapeType(type) ? type : 'rectangle');

/** The size a shape has when its node states none. */
export const defaultShapeSize = (type: ShapeType): ShapeSize => sizes[type] ?? { width: 150, height: 80 };

const sides = [
  [Position.Top, 'target', 0.5, 0],
  [Position.Right, 'source', 1, 0.5],
  [Position.Bottom, 'source', 0.5, 1],
  [Position.Left, 'target', 0, 0.5],
] as const;

/**
 * The outline of a shape, its handles and the box of its text, for one size. It is pure.
 *
 * @param type - the shape
 * @param width - the width of the node, in flow coordinates
 * @param height - its height
 *
 * @example
 * ```ts
 * shapeOutline('diamond', 100, 60).path; // 'M 50 0 L 100 30 L 50 60 L 0 30 Z'
 * ```
 */
export function shapeOutline(type: ShapeType, width: number, height: number): ShapeOutline {
  const w = Math.max(width, 0);
  const h = Math.max(height, 0);
  const { path, detail = '', closed = true, at = {}, text } = drawings[type](w, h);
  const handles = sides.flatMap(([side, sideType, fx, fy]): ShapeAnchor[] => {
    const own = at[side];
    if (own === null) return [];
    const place = own ?? { x: fx * w, y: fy * h };
    // The one handle of an annotation is where the arrow to what it says starts.
    return [{ side, type: type === 'annotation' ? 'source' : sideType, x: round(place.x), y: round(place.y) }];
  });
  return { path, detail, closed, handles, textBox: text };
}

/** The width and height of a handle of the kit's styles. */
const handleSize = 6;

/**
 * The handles of a shape as `Node.handles`. A node that has them is joined to its edges before anything is measured,
 * so also in the server's HTML. In the browser the measured handles take their place.
 *
 * @param type - the shape
 * @param width - the width of the node
 * @param height - its height
 *
 * @example
 * ```ts
 * { id: 'a', type: 'diamond', position, width: 100, height: 60, handles: shapeHandles('diamond', 100, 60), data: {} }
 * ```
 */
export function shapeHandles(type: ShapeType, width: number, height: number): NodeHandle[] {
  return shapeOutline(type, width, height).handles.map(({ side, type: handleType, x, y }) => ({
    id: side,
    type: handleType,
    position: side,
    x: x - handleSize / 2,
    y: y - handleSize / 2,
    width: handleSize,
    height: handleSize,
  }));
}
