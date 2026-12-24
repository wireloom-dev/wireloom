/* Where a box may snap to, and what it is in line with then. Rectangles in, rectangles out: no flow, no DOM. */
import type { Rect, XYPosition } from '@wireloom/kernel';

/** A box on `x` is moved to the left or right; the lines it snaps to are vertical. */
export type Axis = 'x' | 'y';

/** Which sides of the box move: both in a drag, one of them or none in a resize. */
export interface MovingSides {
  readonly start: boolean;
  readonly end: boolean;
}

/** A box on its way, before it snaps. */
export interface Scene {
  /** Where the user wants it. */
  readonly box: Readonly<Rect>;
  /** What it may snap to. */
  readonly neighbours: readonly Readonly<Rect>[];
  readonly moving: Readonly<Record<Axis, MovingSides>>;
}

/** One thing to draw: a line through edges or centres that are in line, or a gap that is as wide as another one. */
export interface Guide {
  readonly kind: 'line' | 'gap';
  readonly axis: Axis;
  readonly from: Readonly<XYPosition>;
  readonly to: Readonly<XYPosition>;
}

interface Span {
  readonly start: number;
  readonly end: number;
}

/** What two numbers may differ by and still be the same place: sums of fractions are not exact. */
export const EPSILON = 1e-6;

const other = (axis: Axis): Axis => (axis === 'x' ? 'y' : 'x');
const middleOf = ({ start, end }: Span): number => (start + end) / 2;

function spanOf(rect: Readonly<Rect>, axis: Axis): Span {
  const start = rect[axis];
  return { start, end: start + (axis === 'x' ? rect.width : rect.height) };
}

/** The point with a coordinate on an axis and one on the other. */
const pointAt = (axis: Axis, along: number, across: number): XYPosition =>
  axis === 'x' ? { x: along, y: across } : { x: across, y: along };

/** The coordinates of the box that look for a line. The centre does only when the whole box moves. */
function* seeking(span: Span, { start, end }: MovingSides): Generator<number> {
  if (start) yield span.start;
  if (end) yield span.end;
  if (start && end) yield middleOf(span);
}

/** The two nearest neighbours beside the box in its row, or in its column, the nearest first. */
interface Row {
  readonly before: readonly Readonly<Rect>[];
  readonly after: readonly Readonly<Rect>[];
}

function rowOf(box: Readonly<Rect>, neighbours: Scene['neighbours'], axis: Axis): Row {
  const own = spanOf(box, axis);
  const across = spanOf(box, other(axis));
  const inRow = neighbours.filter((rect) => {
    const span = spanOf(rect, axis);
    const beside = spanOf(rect, other(axis));
    // What the box is in, such as its parent, is not beside it.
    const isAround = span.start <= own.start && span.end >= own.end;
    return !isAround && beside.start < across.end && beside.end > across.start;
  });
  /** The nearest one that ends before a coordinate. */
  const last = (rects: Scene['neighbours'], limit: number): Readonly<Rect> | undefined =>
    rects.reduce<Readonly<Rect> | undefined>((found, rect) => {
      const { end } = spanOf(rect, axis);
      return end <= limit && (!found || end > spanOf(found, axis).end) ? rect : found;
    }, undefined);
  const first = (rects: Scene['neighbours'], limit: number): Readonly<Rect> | undefined =>
    rects.reduce<Readonly<Rect> | undefined>((found, rect) => {
      const { start } = spanOf(rect, axis);
      return start >= limit && (!found || start < spanOf(found, axis).start) ? rect : found;
    }, undefined);
  const isBefore = (rect: Readonly<Rect>): boolean => middleOf(spanOf(rect, axis)) < middleOf(own);
  const before = last(inRow.filter(isBefore), Infinity);
  const after = first(
    inRow.filter((rect) => !isBefore(rect)),
    -Infinity,
  );
  return {
    before: before ? [before, last(inRow, spanOf(before, axis).start) ?? []].flat() : [],
    after: after ? [after, first(inRow, spanOf(after, axis).end) ?? []].flat() : [],
  };
}

/** Two gaps that become equal, each between two boxes that follow each other. */
interface Spacing {
  /** How far the moving sides go for it. */
  readonly offset: number;
  readonly gaps: readonly (readonly [Readonly<Rect>, Readonly<Rect>])[];
}

/** The ways to have equal gaps: as the two before the box, as the two behind it, and the same on both sides. */
function* spacings(box: Readonly<Rect>, { before, after }: Row, axis: Axis, moving: MovingSides): Generator<Spacing> {
  const gap = (a: Readonly<Rect>, b: Readonly<Rect>): number => spanOf(b, axis).start - spanOf(a, axis).end;
  const [left, beyondLeft] = before;
  const [right, beyondRight] = after;
  if (left && beyondLeft && moving.start) {
    const size = gap(beyondLeft, left);
    const gaps = [[beyondLeft, left] as const, [left, box] as const];
    if (size > EPSILON) yield { offset: size - gap(left, box), gaps };
  }
  if (right && beyondRight && moving.end) {
    const size = gap(right, beyondRight);
    const gaps = [[box, right] as const, [right, beyondRight] as const];
    if (size > EPSILON) yield { offset: gap(box, right) - size, gaps };
  }
  if (left && right && (moving.start || moving.end)) {
    const difference = gap(box, right) - gap(left, box);
    const offset = moving.start && moving.end ? difference / 2 : difference;
    const size = gap(left, box) + (moving.start ? offset : 0);
    if (size > EPSILON) yield { offset, gaps: [[left, box] as const, [box, right] as const] };
  }
}

/**
 * How far the moving sides of a box have to go on one axis to be in line with a neighbour or to have equal gaps.
 * Of several places the nearest one.
 *
 * @param tolerance - the farthest it may go
 * @param isAllowed - says no to an offset the box must not make
 * @returns the offset, 0 when the box is in line already, `undefined` when nothing is near
 */
export function findOffset(
  scene: Scene,
  axis: Axis,
  tolerance: number,
  isAllowed: (offset: number) => boolean = () => true,
): number | undefined {
  const { box, neighbours } = scene;
  const moving = scene.moving[axis];
  let nearest: number | undefined;
  const offer = (offset: number): void => {
    const distance = Math.abs(offset);
    if (distance <= tolerance && distance < Math.abs(nearest ?? Infinity) && isAllowed(offset)) nearest = offset;
  };
  for (const at of seeking(spanOf(box, axis), moving)) {
    for (const rect of neighbours) {
      const span = spanOf(rect, axis);
      offer(span.start - at);
      offer(span.end - at);
      offer(middleOf(span) - at);
    }
  }
  for (const { offset } of spacings(box, rowOf(box, neighbours, axis), axis, moving)) offer(offset);
  return nearest;
}

/** The line through a coordinate of the box and every neighbour that has an edge or its centre there. */
function lineAt(box: Readonly<Rect>, neighbours: Scene['neighbours'], axis: Axis, at: number): Guide | undefined {
  const isThere = (coordinate: number): boolean => Math.abs(coordinate - at) <= EPSILON;
  let { start, end } = spanOf(box, other(axis));
  let found = false;
  for (const rect of neighbours) {
    const span = spanOf(rect, axis);
    if (!isThere(span.start) && !isThere(span.end) && !isThere(middleOf(span))) continue;
    const across = spanOf(rect, other(axis));
    found = true;
    start = Math.min(start, across.start);
    end = Math.max(end, across.end);
  }
  return found ? { kind: 'line', axis, from: pointAt(axis, at, start), to: pointAt(axis, at, end) } : undefined;
}

/** A gap, in the middle of where the two boxes face each other. */
function gapBetween(a: Readonly<Rect>, b: Readonly<Rect>, axis: Axis): Guide {
  const one = spanOf(a, other(axis));
  const two = spanOf(b, other(axis));
  const across = (Math.max(one.start, two.start) + Math.min(one.end, two.end)) / 2;
  return {
    kind: 'gap',
    axis,
    from: pointAt(axis, spanOf(a, axis).end, across),
    to: pointAt(axis, spanOf(b, axis).start, across),
  };
}

/**
 * What a box is in line with on an axis, and the gaps beside it that are equal. An offset of `findOffset` on this
 * axis always gives at least one guide.
 *
 * @param scene - the box before it snapped, which decides who is beside it
 * @param placed - the box where it is now. Something else may have stopped it, far from where it was wanted
 */
export function findGuides(scene: Scene, axis: Axis, placed: Readonly<Rect>): Guide[] {
  const { box, neighbours } = scene;
  const moving = scene.moving[axis];
  const guides: Guide[] = [];
  for (const at of seeking(spanOf(placed, axis), moving)) {
    // The centre comes last. It says nothing new when an edge is in line.
    const isCentre = moving.start && moving.end && at === middleOf(spanOf(placed, axis));
    const line = isCentre && guides.length > 0 ? undefined : lineAt(placed, neighbours, axis, at);
    if (line) guides.push(line);
  }
  const drawn = new Set<Readonly<Rect>>();
  for (const { offset, gaps } of spacings(placed, rowOf(box, neighbours, axis), axis, moving)) {
    if (Math.abs(offset) > EPSILON) continue;
    for (const [a, b] of gaps) {
      if (drawn.has(a)) continue;
      drawn.add(a);
      guides.push(gapBetween(a, b, axis));
    }
  }
  return guides;
}
