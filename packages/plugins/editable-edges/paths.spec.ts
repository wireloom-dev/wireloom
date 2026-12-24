import * as fc from 'fast-check';
import {
  Position,
  edgePaths,
  getNearestPointOnPath,
  getPathBounds,
  getPathCurves,
  type EdgePathFn,
  type XYPosition,
} from '@wireloom/kernel';
import { bezierPath, catmullRomPath, editableEdgePaths, linearPath } from './public-api';

const ends = {
  sourceX: 0,
  sourceY: 0,
  targetX: 300,
  targetY: 0,
  sourcePosition: Position.Right,
  targetPosition: Position.Left,
};
const functions = Object.entries(editableEdgePaths);
const point = fc.record({ x: fc.integer({ min: -500, max: 500 }), y: fc.integer({ min: -500, max: 500 }) });
const line = fc.record({ source: point, target: point, points: fc.array(point, { maxLength: 6 }) });
const draw = (
  path: EdgePathFn,
  { source, target, points }: Record<'source' | 'target', XYPosition> & { points: XYPosition[] },
) => path({ ...ends, sourceX: source.x, sourceY: source.y, targetX: target.x, targetY: target.y, points });

describe.each(functions)('%s', (_, path) => {
  it('goes from the source through every control point, in order, to the target', async () => {
    await fc.assert(
      fc.property(line, ({ source, target, points }) => {
        const [d, x, y] = draw(path, { source, target, points });
        const numbers = getPathCurves(d);
        expect(numbers.every((value) => Number.isFinite(value))).toBe(true);
        const stops = Array.from({ length: numbers.length / 8 }, (__, index) =>
          numbers.slice(index * 8 + 6, index * 8 + 8),
        );
        // A piece without an extent is not among the curves, so points at one place count once.
        const wanted = [source, ...points, target].flatMap(({ x: a, y: b }, index, all) => {
          const before = all[index - 1];
          return index === 0 || (before?.x === a && before.y === b) ? [] : [[a, b]];
        });
        // Between two points at one place a bezier edge may make a loop, so it can have more stops.
        for (const stop of wanted) expect(stops).toContainEqual(stop);
        const nearest = getNearestPointOnPath(d, { x, y });
        expect(Math.hypot(nearest.x - x, nearest.y - y)).toBeLessThan(0.01);
      }),
      { seed: 415 },
    );
  });

  it('leaves out a saved point that is none', () => {
    const broken = [{ x: Number.NaN, y: 0 }, { x: 150, y: 80 }, { x: 1 } as XYPosition];
    expect(path({ ...ends, points: broken })).toEqual(path({ ...ends, points: [{ x: 150, y: 80 }] }));
  });

  it('depends on nothing but its parameters', () => {
    const params = Object.freeze({ ...ends, points: Object.freeze([Object.freeze({ x: 9, y: 9 })]) });
    expect(path(params)).toEqual(path(params));
  });
});

describe('linearPath', () => {
  it('draws straight lines, with the label in the middle of their length', () => {
    const points = [
      { x: 0, y: 100 },
      { x: 300, y: 100 },
    ];
    expect(linearPath({ ...ends, points })).toEqual(['M0,0 L0,100 L300,100 L300,0', 150, 100, 150, 100]);
    expect(linearPath(ends)).toEqual(['M0,0 L300,0', 150, 0, 150, 0]);
  });
});

describe('catmullRomPath', () => {
  it('is straight without a control point', () => {
    expect(getPathBounds(catmullRomPath(ends)[0])).toEqual({ x: 0, y: 0, width: 300, height: 0 });
  });

  it('is smooth at a control point', () => {
    const [d] = catmullRomPath({
      ...ends,
      points: [
        { x: 100, y: 100 },
        { x: 200, y: -50 },
      ],
    });
    const c = getPathCurves(d);
    for (const at of [8, 16]) {
      const incoming = Math.atan2((c[at - 1] ?? 0) - (c[at - 3] ?? 0), (c[at - 2] ?? 0) - (c[at - 4] ?? 0));
      const outgoing = Math.atan2((c[at + 3] ?? 0) - (c[at + 1] ?? 0), (c[at + 2] ?? 0) - (c[at] ?? 0));
      expect(incoming).toBeCloseTo(outgoing, 9);
    }
  });

  it('stays near its points when two of them are close together', () => {
    const [d] = catmullRomPath({
      ...ends,
      points: [
        { x: 150, y: 100 },
        { x: 151, y: 100 },
      ],
    });
    const { y, height } = getPathBounds(d);
    expect(y).toBeGreaterThan(-5);
    expect(height).toBeLessThan(110);
  });
});

describe('bezierPath', () => {
  const sides = Object.values(Position);
  it.each(sides.flatMap((from) => sides.map((to) => [from, to] as const)))(
    'is the built-in edge without a control point, from %s to %s',
    (sourcePosition, targetPosition) => {
      for (const curvature of [undefined, 0.6]) {
        const params = {
          ...ends,
          targetY: 120,
          sourcePosition,
          targetPosition,
          ...(curvature !== undefined && { curvature }),
        };
        const own = getPathCurves(bezierPath(params)[0]);
        for (const [index, value] of getPathCurves(edgePaths.default(params)[0]).entries()) {
          expect(own[index]).toBeCloseTo(value, 9);
        }
      }
    },
  );

  it('uses the sides a flow has by default', () => {
    const { sourceX, sourceY, targetX, targetY } = ends;
    const plain = { sourceX, sourceY, targetX, targetY };
    expect(getPathCurves(bezierPath(plain)[0])).toEqual(getPathCurves(edgePaths.default(plain)[0]));
  });

  it('leaves and enters the nodes straight also with control points', () => {
    const c = getPathCurves(bezierPath({ ...ends, points: [{ x: 150, y: 90 }] })[0]);
    expect([c[1], c[3]]).toEqual([0, 0]);
    expect([c[13], c[15]]).toEqual([0, 0]);
    expect(c[2]).toBeGreaterThan(0);
    expect(c[12]).toBeLessThan(300);
  });
});
