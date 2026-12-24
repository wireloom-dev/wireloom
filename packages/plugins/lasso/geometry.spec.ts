import * as fc from 'fast-check';
import type { Rect, XYPosition } from '@wireloom/kernel';
import { boundsOf, crossesRect, distanceToSegment, isInLasso, isInPolygon, pathThrough, simplify } from './geometry';

/** `fc.assert` with the seed of this repository, so a failure repeats. Await it. */
const check = <Ts>(property: Parameters<typeof fc.assert<Ts>>[0]) => fc.assert(property, { seed: 0x1f10 });

const coordinate = fc.integer({ min: -1000, max: 1000 });
const size = fc.integer({ min: 1, max: 300 });
const point = fc.record<XYPosition>({ x: coordinate, y: coordinate });
const rect = fc.record<Rect>({ x: coordinate, y: coordinate, width: size, height: size });
const line = fc.array(point, { minLength: 2, maxLength: 60 });

const corners = ({ x, y, width, height }: Rect): XYPosition[] => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
];
const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const contains = (a: Rect, b: Rect): boolean =>
  a.x <= b.x && a.y <= b.y && a.x + a.width >= b.x + b.width && a.y + a.height >= b.y + b.height;

/** A U: two arms of 100 and a base, open at the top. */
const u = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 200 },
  { x: 200, y: 200 },
  { x: 200, y: 0 },
  { x: 300, y: 0 },
  { x: 300, y: 300 },
  { x: 0, y: 300 },
];

describe('the lasso', () => {
  it('of a rectangle takes what the marquee would take, partly and fully', async () => {
    await check(
      fc.property(rect, rect, (drawn, node) => {
        expect(isInLasso(node, corners(drawn), true)).toBe(overlap(drawn, node));
        expect(isInLasso(node, corners(drawn), false)).toBe(contains(drawn, node));
      }),
    );
  });

  it('takes fully only what it takes partly, whatever its shape', async () => {
    await check(
      fc.property(rect, line, (node, polygon) => {
        if (isInLasso(node, polygon, false)) expect(isInLasso(node, polygon, true)).toBe(true);
      }),
    );
  });

  it('that is fully around a rectangle is around every point of it', async () => {
    await check(
      fc.property(rect, line, fc.double({ min: 0.01, max: 0.99, noNaN: true }), (node, polygon, part) => {
        fc.pre(isInLasso(node, polygon, false));
        expect(isInPolygon({ x: node.x + node.width * part, y: node.y + node.height * part }, polygon)).toBe(true);
      }),
    );
  });

  it('leaves what lies in the mouth of a U, which its bounding box holds', () => {
    const inMouth = { x: 120, y: 20, width: 60, height: 40 };
    const inArm = { x: 20, y: 20, width: 60, height: 40 };
    const acrossArm = { x: 80, y: 20, width: 60, height: 40 };
    expect([inMouth, inArm, acrossArm].map((node) => isInLasso(node, u, true))).toEqual([false, true, true]);
    expect([inMouth, inArm, acrossArm].map((node) => isInLasso(node, u, false))).toEqual([false, true, false]);
  });

  it('takes a rectangle it lies inside of partly, and none without three points', () => {
    const around = { x: -500, y: -500, width: 1000, height: 1000 };
    expect(isInLasso(around, u, true)).toBe(true);
    expect(isInLasso(around, u, false)).toBe(false);
    expect(isInLasso(around, u.slice(0, 2), true)).toBe(false);
  });

  it('does not count a segment along the border as one through the inside', () => {
    const node = { x: 0, y: 0, width: 10, height: 10 };
    expect(crossesRect({ x: -5, y: 0 }, { x: 15, y: 0 }, node)).toBe(false);
    expect(crossesRect({ x: 0, y: -5 }, { x: 0, y: 15 }, node)).toBe(false);
    expect(crossesRect({ x: -5, y: 5 }, { x: 15, y: 5 }, node)).toBe(true);
    expect(crossesRect({ x: 2, y: 2 }, { x: 3, y: 3 }, node)).toBe(true);
    expect(crossesRect({ x: 20, y: 20 }, { x: 30, y: 30 }, node)).toBe(false);
  });
});

describe('simplify', () => {
  const tolerances = fc.integer({ min: 0, max: 50 });

  it('keeps the ends and points of the line, in their order', async () => {
    await check(
      fc.property(line, tolerances, (points, tolerance) => {
        const result = simplify(points, tolerance);
        expect(result[0]).toBe(points[0]);
        expect(result.at(-1)).toBe(points.at(-1));
        let from = 0;
        for (const kept of result) {
          from = points.indexOf(kept, from) + 1;
          expect(from).toBeGreaterThan(0);
        }
      }),
    );
  });

  it('keeps every point within the tolerance of what is left', async () => {
    await check(
      fc.property(line, tolerances, (points, tolerance) => {
        const result = simplify(points, tolerance);
        for (const each of points) {
          const away = result.slice(1).map((end, index) => distanceToSegment(each, result[index] ?? end, end));
          expect(Math.min(...away)).toBeLessThanOrEqual(tolerance + 1e-9);
        }
      }),
    );
  });

  it('leaves out the points of a straight line, and takes a long one without a stack', () => {
    const straight = Array.from({ length: 20_000 }, (_, x) => ({ x, y: 0 }));
    expect(simplify(straight, 1)).toEqual([straight[0], straight.at(-1)]);
  });
});

describe('lines', () => {
  it('have their points inside their bounds', async () => {
    await check(
      fc.property(line, (points) => {
        const { x, y, width, height } = boundsOf(points);
        for (const each of points) {
          expect(each.x >= x && each.x <= x + width && each.y >= y && each.y <= y + height).toBe(true);
        }
      }),
    );
    expect(boundsOf([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it('are written as a path, open or closed', () => {
    const points = [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ];
    expect(pathThrough(points)).toBe('M1,2 L3,4');
    expect(pathThrough(points, true)).toBe('M1,2 L3,4 Z');
    expect(pathThrough([])).toBe('');
  });
});
