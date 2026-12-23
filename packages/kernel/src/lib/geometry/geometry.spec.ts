import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { CoordinateExtent, InternalNode, NodeBase, Transform } from '../model/index.js';
import { arbitraries, checkProperty } from '../testing/property.js';
import * as geometry from './index.js';

const { position, dimensions, rect, viewport } = arbitraries;
const transform = viewport.map(({ x, y, zoom }): Transform => [x, y, zoom]);
const cell = fc.double({ min: 0.1, max: 500, noNaN: true });
const grid = fc.tuple(cell, cell);

const node = (fields: Partial<NodeBase> = {}): NodeBase => ({
  id: 'a',
  position: { x: 10.25, y: 20.5 },
  data: {},
  ...fields,
});
const internal = (user: NodeBase, x: number, y: number): InternalNode<NodeBase> => ({
  ...user,
  measured: user.measured ?? {},
  internals: { positionAbsolute: { x, y }, z: 0, userNode: user, isParent: false },
});

/** Every number of `actual` is within 1e-9 of the one in `expected`: the operations are rounded. */
function expectClose<Value extends Record<string, number>>(actual: Value | null, expected: Value | null): void {
  expect(Object.keys(actual ?? {})).toEqual(Object.keys(expected ?? {}));
  for (const [key, value] of Object.entries(expected ?? {})) {
    expect(Math.abs((actual?.[key] ?? NaN) - value), key).toBeLessThanOrEqual(1e-9);
  }
}

describe('coordinate conversion', () => {
  it('returns a screen point after a round trip through flow coordinates', () =>
    checkProperty(
      fc.property(position, transform, (point, t) => {
        expectClose(geometry.rendererPointToPoint(geometry.pointToRendererPoint(point, t), t), point);
      }),
    ));

  it('returns a screen rectangle after a round trip through flow coordinates', () =>
    checkProperty(
      fc.property(rect, transform, (area, t) => {
        expectClose(geometry.rendererRectToRect(geometry.rectToRendererRect(area, t), t), area);
      }),
    ));

  it('moves the corner of a rectangle like a point and scales its size', () =>
    checkProperty(
      fc.property(rect, transform, (area, t) => {
        const flow = geometry.rectToRendererRect(area, t);
        expect(flow).toMatchObject(geometry.pointToRendererPoint(area, t));
        expect(flow).toMatchObject({ width: area.width / t[2], height: area.height / t[2] });
        const screen = geometry.rendererRectToRect(area, t);
        expect(screen).toMatchObject(geometry.rendererPointToPoint(area, t));
        expect(screen).toMatchObject({ width: area.width * t[2], height: area.height * t[2] });
      }),
    ));

  it('snaps in flow coordinates, after the conversion', () => {
    expect(geometry.pointToRendererPoint({ x: 47, y: 20 }, [10, 0, 2], true, [5, 15])).toEqual({ x: 20, y: 15 });
  });
});

describe('snapping', () => {
  it('changes nothing the second time', () =>
    checkProperty(
      fc.property(position, grid, (point, cells) => {
        const snapped = geometry.snapPosition(point, cells);
        expect(geometry.snapPosition(snapped, cells)).toEqual(snapped);
      }),
    ));
});

describe('clamping', () => {
  const extent = rect.map(({ x, y, width, height }): CoordinateExtent => [
    [x, y],
    [x + width, y + height],
  ]);

  it('never leaves the extent', () =>
    checkProperty(
      fc.property(position, extent, (point, [min, max]) => {
        const { x, y } = geometry.clampPosition(point, [min, max]);
        expect(x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1]).toBe(true);
      }),
    ));

  it('keeps a child that fits completely inside its parent', () => {
    const share = fc.double({ min: 0, max: 1, noNaN: true });
    return checkProperty(
      fc.property(position, rect, share, share, (point, parent, w, h) => {
        const size = { width: parent.width * w, height: parent.height * h };
        const user = node({ width: parent.width, height: parent.height });
        const { x, y } = geometry.clampPositionToParent(point, size, internal(user, parent.x, parent.y));
        const roomy = {
          x: parent.x - 1e-9,
          y: parent.y - 1e-9,
          width: parent.width + 2e-9,
          height: parent.height + 2e-9,
        };
        expect(geometry.rectContainsRect(roomy, { x, y, ...size })).toBe(true);
      }),
    );
  });

  it('aligns a node larger than the extent with the far corner, as upstream', () => {
    const extentOfTen: CoordinateExtent = [
      [0, 0],
      [10, 10],
    ];
    expect(geometry.clampPosition({ x: 5, y: 5 }, extentOfTen, { width: 30, height: 4 })).toEqual({ x: -20, y: 5 });
  });
});

describe('unions', () => {
  it('are commutative', () =>
    checkProperty(
      fc.property(rect, rect, (a, b) => {
        expect(geometry.getBoundsOfRects(a, b)).toEqual(geometry.getBoundsOfRects(b, a));
      }),
    ));

  it('are associative', () =>
    checkProperty(
      fc.property(rect, rect, rect, (a, b, c) => {
        const { getBoundsOfRects } = geometry;
        expectClose(getBoundsOfRects(getBoundsOfRects(a, b), c), getBoundsOfRects(a, getBoundsOfRects(b, c)));
      }),
    ));

  it('of an iterable equal the pairwise unions, in any order', () =>
    checkProperty(
      fc.property(fc.array(rect, { minLength: 1 }), (list) => {
        const pairwise = list.reduce((a, b) => geometry.getBoundsOfRects(a, b));
        expectClose(geometry.getUnionOfRects(list), pairwise);
        expect(geometry.getUnionOfRects([...list].reverse())).toEqual(geometry.getUnionOfRects(list));
      }),
    ));

  it('of an iterable keep no item: one object may be yielded again and again', () => {
    function* reused() {
      const area = { x: 0, y: 0, width: 10, height: 10 };
      yield area;
      yield Object.assign(area, { x: -5, y: 30 });
      yield Object.assign(area, { x: 40, y: 2, width: 0.5 });
    }
    expect(geometry.getUnionOfRects(reused())).toEqual({ x: -5, y: 0, width: 45.5, height: 40 });
  });

  it('of nothing are null', () => {
    expect(geometry.getUnionOfRects([])).toBeNull();
  });
});

describe('containment and distance', () => {
  it('contains a rectangle exactly when it contains both of its corners', () => {
    // Small integers, so that nested, touching and separate rectangles all occur.
    const small = fc.integer({ min: 0, max: 6 });
    const area = fc.record({ x: small, y: small, width: small, height: small });
    return checkProperty(
      fc.property(area, area, (outer, inner) => {
        const { x, y, x2, y2 } = geometry.rectToBox(inner);
        expect(geometry.rectContainsRect(outer, inner)).toBe(
          geometry.rectContainsPoint(outer, { x, y }) && geometry.rectContainsPoint(outer, { x: x2, y: y2 }),
        );
        expect(geometry.rectContainsRect(outer, outer)).toBe(true);
      }),
      { numRuns: 1000 },
    );
  });

  it('counts the edges as inside', () => {
    const area = { x: 0, y: 0, width: 10, height: 10 };
    expect(geometry.rectContainsPoint(area, { x: 0, y: 10 })).toBe(true);
    expect(geometry.rectContainsPoint(area, { x: 5, y: 10.001 })).toBe(false);
    expect(geometry.rectContainsPoint(area, { x: 5, y: -0.001 })).toBe(false);
  });

  it('has distance 0 exactly for the points inside', () =>
    checkProperty(
      fc.property(position, rect, (point, area) => {
        expect(geometry.getDistanceToRect(point, area) === 0).toBe(geometry.rectContainsPoint(area, point));
        expect(geometry.getDistanceToRect(area, area)).toBe(0);
      }),
    ));

  it('is the distance to the nearest point of the rectangle', () =>
    checkProperty(
      fc.property(position, rect, (point, area) => {
        const { x, y, x2, y2 } = geometry.rectToBox(area);
        const nearest = { x: geometry.clamp(point.x, x, x2), y: geometry.clamp(point.y, y, y2) };
        const distance = Math.hypot(point.x - nearest.x, point.y - nearest.y);
        expect(Math.abs(geometry.getDistanceToRect(point, area) - distance)).toBeLessThanOrEqual(1e-9);
      }),
    ));

  it('measures beside an edge and across a corner', () => {
    const area = { x: 0, y: 0, width: 10, height: 10 };
    expect(geometry.getDistanceToRect({ x: 5, y: -7 }, area)).toBe(7);
    expect(geometry.getDistanceToRect({ x: 13, y: 14 }, area)).toBe(5);
  });
});

describe('node sizes', () => {
  it('are read measured first, then explicit, then initial, each side on its own', () => {
    const initial = { initialWidth: 1, initialHeight: 2 };
    const explicit = { ...initial, width: 3, height: 4 };
    expect(geometry.getNodeDimensions({ ...explicit, measured: { width: 5, height: 6 } })).toEqual({
      width: 5,
      height: 6,
    });
    expect(geometry.getNodeDimensions({ ...explicit, measured: { width: 0 } })).toEqual({ width: 0, height: 4 });
    expect(geometry.getNodeDimensions(initial)).toEqual({ width: 1, height: 2 });
    expect(geometry.getNodeDimensions({})).toEqual({ width: 0, height: 0 });
  });
});

it('passes sub-pixel values through unrounded', () => {
  const user = node({ measured: { width: 0.3, height: 0.7 } });
  expect(geometry.nodeToRect(user)).toEqual({ x: 10.25, y: 20.5, width: 0.3, height: 0.7 });
  expect(geometry.rendererPointToPoint({ x: 0.1, y: 0.2 }, [0.25, 0.5, 1])).toEqual({ x: 0.35, y: 0.7 });
});

describe('the variants that write into a supplied object', () => {
  const user = node({ width: 30, height: 40, origin: [0.5, 1] });
  const plain = node({ initialWidth: 3, initialHeight: 4 });
  const parent = internal(user, 100.5, 200.25);
  const point = { x: 12.3, y: 987.6 };
  const a = { x: 1.5, y: -2, width: 10, height: 20.25 };
  const b = { x: -4, y: 6, width: 3, height: 80 };
  const boxA = geometry.rectToBox(a);
  const boxB = geometry.rectToBox(b);
  const size = { width: 5, height: 6 };
  const t: Transform = [10, 20, 1.5];
  const extent: CoordinateExtent = [
    [0, 0],
    [50, 60],
  ];
  const nodes = new Map([['a', parent]]);
  const target = () => ({ x: NaN, y: NaN, x2: NaN, y2: NaN, width: NaN, height: NaN });
  type Target = ReturnType<typeof target>;

  it.each<[string, object, (into: Target) => object]>([
    [
      'clampPosition',
      geometry.clampPosition(point, extent, size),
      (o) => geometry.clampPositionInto(o, point, extent, size),
    ],
    [
      'clampPositionToParent',
      geometry.clampPositionToParent(point, size, parent),
      (o) => geometry.clampPositionToParentInto(o, point, size, parent),
    ],
    ['snapPosition', geometry.snapPosition(point), (o) => geometry.snapPositionInto(o, point)],
    ['snapPosition, grid', geometry.snapPosition(point, [7, 9]), (o) => geometry.snapPositionInto(o, point, [7, 9])],
    ['rectToBox', geometry.rectToBox(a), (o) => geometry.rectToBoxInto(o, a)],
    ['boxToRect', geometry.boxToRect(boxA), (o) => geometry.boxToRectInto(o, boxA)],
    ['getBoundsOfBoxes', geometry.getBoundsOfBoxes(boxA, boxB), (o) => geometry.getBoundsOfBoxesInto(o, boxA, boxB)],
    ['getBoundsOfRects', geometry.getBoundsOfRects(a, b), (o) => geometry.getBoundsOfRectsInto(o, a, b)],
    ['getNodeDimensions', geometry.getNodeDimensions(user), (o) => geometry.getNodeDimensionsInto(o, user)],
    [
      'getNodePositionWithOrigin',
      geometry.getNodePositionWithOrigin(user),
      (o) => geometry.getNodePositionWithOriginInto(o, user),
    ],
    ['nodeToRect, user node', geometry.nodeToRect(plain, [1, 1]), (o) => geometry.nodeToRectInto(o, plain, [1, 1])],
    ['nodeToRect, internal node', geometry.nodeToRect(parent), (o) => geometry.nodeToRectInto(o, parent)],
    ['nodeToBox, user node', geometry.nodeToBox(plain, [1, 1]), (o) => geometry.nodeToBoxInto(o, plain, [1, 1])],
    ['nodeToBox, internal node', geometry.nodeToBox(parent), (o) => geometry.nodeToBoxInto(o, parent)],
    [
      'evaluateAbsolutePosition',
      geometry.evaluateAbsolutePosition(point, size, 'a', nodes, [0, 0]),
      (o) => geometry.evaluateAbsolutePositionInto(o, point, size, 'a', nodes, [0, 0]),
    ],
    [
      'pointToRendererPoint',
      geometry.pointToRendererPoint(point, t),
      (o) => geometry.pointToRendererPointInto(o, point, t),
    ],
    [
      'pointToRendererPoint, snapped',
      geometry.pointToRendererPoint(point, t, true),
      (o) => geometry.pointToRendererPointInto(o, point, t, true),
    ],
    [
      'rendererPointToPoint',
      geometry.rendererPointToPoint(point, t),
      (o) => geometry.rendererPointToPointInto(o, point, t),
    ],
    ['rectToRendererRect', geometry.rectToRendererRect(a, t), (o) => geometry.rectToRendererRectInto(o, a, t)],
    ['rendererRectToRect', geometry.rendererRectToRect(a, t), (o) => geometry.rendererRectToRectInto(o, a, t)],
  ])('%s returns the target with the same numbers', (_, expected, write) => {
    const into = target();
    expect(write(into)).toBe(into);
    // toEqual, not toMatchObject: a field the function does not own stays untouched.
    expect(into).toEqual({ ...target(), ...expected });
  });

  it('may write into the object they read', () =>
    checkProperty(
      fc.property(rect, rect, transform, dimensions, (first, second, t2, node2) => {
        const same = <Value extends object>(value: Value, write: (value: Value) => object, expected: object) => {
          expect(write({ ...value })).toMatchObject(expected);
        };
        same(first, (r) => geometry.getBoundsOfRectsInto(r, r, second), geometry.getBoundsOfRects(first, second));
        same(first, (r) => geometry.getBoundsOfRectsInto(r, second, r), geometry.getBoundsOfRects(second, first));
        same(first, (r) => geometry.rectToRendererRectInto(r, r, t2), geometry.rectToRendererRect(first, t2));
        same(first, (r) => geometry.rendererRectToRectInto(r, r, t2), geometry.rendererRectToRect(first, t2));
        same(
          first,
          (r) => geometry.pointToRendererPointInto(r, r, t2, true),
          geometry.pointToRendererPoint(first, t2, true),
        );
        same(first, (r) => geometry.rendererPointToPointInto(r, r, t2), geometry.rendererPointToPoint(first, t2));
        same(
          first,
          (r) => geometry.clampPositionInto(r, r, extent, node2),
          geometry.clampPosition(first, extent, node2),
        );
        const [one, two] = [geometry.rectToBox(first), geometry.rectToBox(second)];
        same(one, (value) => geometry.getBoundsOfBoxesInto(value, value, two), geometry.getBoundsOfBoxes(one, two));
      }),
    ));
});
