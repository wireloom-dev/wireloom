/* A resize that snaps: the sides that move go to a line, as far as the limits of the node let them. */
import { defaults, type Box, type Rect } from '@wireloom/kernel';
import { EPSILON, findOffset, type Axis, type Scene } from './align';

/** What a resize must keep to. */
export interface ResizeBounds {
  /** The area the node must not leave: its extent, and a parent that would grow. */
  readonly outer: Readonly<Box>;
  /** The area it must cover: the children that are bound to it. */
  readonly inner: Readonly<Box>;
  /** Whether width and height keep their ratio. */
  readonly keepsRatio: boolean;
}

/** No limit on one side of a box: everything is inside the outer one, and nothing is in the inner one. */
export const everywhere: Readonly<Box> = { x: -Infinity, y: -Infinity, x2: Infinity, y2: Infinity };
export const nowhere: Readonly<Box> = { x: Infinity, y: Infinity, x2: -Infinity, y2: -Infinity };

type Offsets = Readonly<Record<Axis, number>>;

/** The box with its moving sides pushed on. */
function stretch({ box, moving }: Scene, by: Offsets): Rect {
  const along = (axis: Axis, size: number): readonly [number, number] => {
    const { start } = moving[axis];
    return start ? [box[axis] + by[axis], size - by[axis]] : [box[axis], size + by[axis]];
  };
  const [x, width] = along('x', box.width);
  const [y, height] = along('y', box.height);
  return { x, y, width, height };
}

/** Whether the sides that moved are where they may be. The others have not been touched. */
function fits({ x, y, width, height }: Rect, { moving }: Scene, { outer, inner }: ResizeBounds): boolean {
  const smallest = defaults.resizeMinSize;
  const isBetween = (value: number, low: number, high: number): boolean =>
    value >= low - EPSILON && value <= high + EPSILON;
  return (
    width >= smallest &&
    height >= smallest &&
    (!moving.x.start || isBetween(x, outer.x, inner.x)) &&
    (!moving.x.end || isBetween(x + width, inner.x2, outer.x2)) &&
    (!moving.y.start || isBetween(y, outer.y, inner.y)) &&
    (!moving.y.end || isBetween(y + height, inner.y2, outer.y2))
  );
}

/**
 * Snaps the moving sides of a box. A side goes at most as far as the tolerance, never past a limit it was within,
 * and a side that does not move stays. With a ratio one axis snaps and the other one follows it.
 *
 * @param scene - the box as the user wants it
 * @param tolerance - how far a side may go
 * @param bounds - what the resize must keep to
 */
export function snapResize(scene: Scene, tolerance: number, bounds: ResizeBounds): Rect {
  const { box, moving } = scene;
  if (!bounds.keepsRatio) {
    const x = findOffset(scene, 'x', tolerance, (offset) => fits(stretch(scene, { x: offset, y: 0 }), scene, bounds));
    const y = findOffset(scene, 'y', tolerance, (offset) => fits(stretch(scene, { x: 0, y: offset }), scene, bounds));
    return stretch(scene, { x: x ?? 0, y: y ?? 0 });
  }
  /** Both offsets when one axis goes by this much. */
  const follow = (axis: Axis, offset: number): Offsets => {
    const isX = axis === 'x';
    const ratio = isX ? box.height / box.width : box.width / box.height;
    const grown = (moving[axis].start ? -offset : offset) * ratio;
    const followed = moving[isX ? 'y' : 'x'].start ? -grown : grown;
    return isX ? { x: offset, y: followed } : { x: followed, y: offset };
  };
  const [nearest] = (['x', 'y'] as const)
    .flatMap((axis) => {
      const offset = findOffset(scene, axis, tolerance, (candidate) => {
        const by = follow(axis, candidate);
        return Math.max(Math.abs(by.x), Math.abs(by.y)) <= tolerance && fits(stretch(scene, by), scene, bounds);
      });
      return offset === undefined ? [] : [{ axis, offset }];
    })
    .sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset));
  return nearest ? stretch(scene, follow(nearest.axis, nearest.offset)) : { ...box };
}
