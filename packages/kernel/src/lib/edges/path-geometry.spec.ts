import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { getDistanceToRect } from '../geometry/index.js';
import { Position, type XYPosition } from '../model/index.js';
import { arbitraries, checkProperty } from '../testing/property.js';
import {
  edgePaths,
  getBezierPath,
  getNearestPointOnPath,
  getPathBounds,
  getPointAtFraction,
  getSmoothStepPath,
  getPathCurves,
  samplePath,
} from './index.js';

const near = fc.integer({ min: -8, max: 8 }).map((step) => step * 5);
const coordinate = fc.oneof(near, fc.double({ min: -2000, max: 2000, noNaN: true }));
const side = fc.constantFrom(Position.Left, Position.Top, Position.Right, Position.Bottom);
/** The path of any built-in type. */
const builtInPath = fc
  .record({
    type: fc.constantFrom('default', 'straight', 'step', 'smoothstep', 'simplebezier'),
    sourceX: coordinate,
    sourceY: coordinate,
    targetX: coordinate,
    targetY: coordinate,
    sourcePosition: side,
    targetPosition: side,
    borderRadius: fc.double({ min: 0, max: 80, noNaN: true }),
  })
  .map(({ type, ...params }) => edgePaths[type](params)[0]);

/** Reads a path a second way, independent of the code under test: points of the true curve by de Casteljau. */
function truePoints(path: string, perSegment = 200): XYPosition[] {
  let from: XYPosition = { x: 0, y: 0 };
  return [...path.matchAll(/[MLQC][^MLQC]*/g)].flatMap(([command]) => {
    const numbers = command.slice(1).trim().split(/[ ,]+/).map(Number);
    const given = numbers.flatMap((x, index) => (index % 2 ? [] : [{ x, y: numbers[index + 1] ?? NaN }]));
    const controls = [from, ...given];
    from = given.at(-1) ?? from;
    if (command.startsWith('M')) return given;
    const casteljau = (points: XYPosition[], t: number): XYPosition =>
      points.length > 1
        ? casteljau(
            points.slice(1).map((b, index) => {
              const a = points[index] ?? b;
              return { x: a.x * (1 - t) + b.x * t, y: a.y * (1 - t) + b.y * t };
            }),
            t,
          )
        : (points[0] ?? from);
    return Array.from({ length: perSegment }, (_, index) => casteljau(controls, (index + 1) / perSegment));
  });
}

const gap = (a: XYPosition, b: XYPosition): number => Math.hypot(a.x - b.x, a.y - b.y);

function distanceToPolyline(point: XYPosition, vertices: readonly XYPosition[]): number {
  return vertices.reduce((shortest, b, index) => {
    const a = vertices[index - 1] ?? b;
    const squared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const along = squared > 0 ? ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / squared : 0;
    const t = Math.min(1, Math.max(0, along));
    return Math.min(shortest, gap(point, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
  }, Infinity);
}

const rounding = 1e-6;
// It curls: its control points are far outside the curve.
const [curl] = getBezierPath({
  sourceX: 0,
  sourceY: 0,
  sourcePosition: Position.Right,
  targetX: -100,
  targetY: 60,
  targetPosition: Position.Left,
});

describe('samplePath', () => {
  it('never leaves the true curve by more than the requested error', () =>
    checkProperty(
      fc.property(builtInPath, fc.double({ min: 0.01, max: 50, noNaN: true }), (path, maxError) => {
        const vertices = samplePath(path, maxError);
        const worst = Math.max(...truePoints(path).map((point) => distanceToPolyline(point, vertices)));
        expect(worst).toBeLessThanOrEqual(maxError + rounding);
      }),
      { numRuns: 300 },
    ));

  it('starts and ends exactly where the path does', () => {
    const vertices = samplePath(curl, 0.1);
    expect(vertices[0]).toEqual({ x: 0, y: 0 });
    expect(vertices.at(-1)).toEqual({ x: -100, y: 60 });
  });

  it('takes more vertices for a smaller error, and none for a straight segment', () => {
    expect(samplePath(curl, 0.01).length).toBeGreaterThan(samplePath(curl, 1).length);
    expect(samplePath('M0 0L100 0L100 50', 0.001)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ]);
  });

  it('is one vertex for a path that is a point', () => {
    expect(samplePath('M 5,6L 5,6', 1)).toEqual([{ x: 5, y: 6 }]);
  });

  it.each([0, -1, NaN])('refuses an error of %s', (maxError) => {
    expect(() => samplePath(curl, maxError)).toThrow(RangeError);
  });
});

describe('getPathCurves', () => {
  it('has a curve as it is and a line as a curve whose control points lie on it', () => {
    expect(getPathCurves('M0,0 C10,0 20,30 40,30 L70,30')).toEqual([
      ...[0, 0, 10, 0, 20, 30, 40, 30],
      ...[40, 30, 50, 30, 60, 30, 70, 30],
    ]);
  });
});

describe('getPathBounds', () => {
  it('contains the path and is touched by it on every side', () =>
    checkProperty(
      fc.property(builtInPath, (path) => {
        const bounds = getPathBounds(path);
        const points = truePoints(path);
        for (const point of points) expect(getDistanceToRect(point, bounds)).toBeLessThanOrEqual(rounding);
        const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
        // The samples miss the outermost point by a little.
        const slack = 1e-3 * (bounds.width + bounds.height) + rounding;
        expect(Math.min(...xs) - bounds.x).toBeLessThanOrEqual(slack);
        expect(Math.min(...ys) - bounds.y).toBeLessThanOrEqual(slack);
        expect(bounds.x + bounds.width - Math.max(...xs)).toBeLessThanOrEqual(slack);
        expect(bounds.y + bounds.height - Math.max(...ys)).toBeLessThanOrEqual(slack);
      }),
    ));

  it('ignores control points outside the curve', () => {
    expect(getPathBounds('M0,0 C0,100 100,100 100,0')).toEqual({ x: 0, y: 0, width: 100, height: 75 });
    expect(getPathBounds('M0 0Q 50,100 100,0').height).toBeCloseTo(50, 9);
  });

  it('is flat for a flat curve and empty for a point', () => {
    expect(getPathBounds('M0,7 C150,7 -50,7 100,7').height).toBe(0);
    expect(getPathBounds('M3 4')).toEqual({ x: 3, y: 4, width: 0, height: 0 });
  });
});

describe('getPointAtFraction', () => {
  it('goes by length, not by the parameter of the curve', () =>
    checkProperty(
      fc.property(builtInPath, fc.double({ min: 0, max: 1, noNaN: true }), (path, fraction) => {
        const points = truePoints(path, 2000);
        const lengths = points.map((point, index) => gap(point, points[index - 1] ?? point));
        const total = lengths.reduce((sum, length) => sum + length, 0);
        let left = fraction * total;
        const expected = points.find((_, index) => (left -= lengths[index] ?? 0) <= 0) ?? points.at(-1);
        const { point } = getPointAtFraction(path, fraction);
        expect(gap(point, expected ?? { x: NaN, y: NaN })).toBeLessThanOrEqual(2e-3 * total + rounding);
      }),
      { numRuns: 200 },
    ));

  it('returns the ends for 0 and 1 and clamps what lies outside', () => {
    expect(getPointAtFraction(curl, 0).point).toEqual({ x: 0, y: 0 });
    expect(getPointAtFraction(curl, 1).point).toEqual({ x: -100, y: 60 });
    expect(getPointAtFraction(curl, -1)).toEqual(getPointAtFraction(curl, 0));
    expect(getPointAtFraction(curl, 2)).toEqual(getPointAtFraction(curl, 1));
  });

  it('returns the direction of travel as a unit vector', () => {
    expect(getPointAtFraction('M0 0L100 0L100 100', 0.25)).toEqual({ point: { x: 50, y: 0 }, tangent: { x: 1, y: 0 } });
    expect(getPointAtFraction('M0 0L100 0L100 100', 0.75)).toEqual({
      point: { x: 100, y: 50 },
      tangent: { x: 0, y: 1 },
    });
    expect(getPointAtFraction(curl, 0).tangent).toEqual({ x: 1, y: 0 });
    expect(getPointAtFraction(curl, 1).tangent).toEqual({ x: 1, y: 0 });
  });

  it('has a direction where a control point lies on the end', () => {
    const path = 'M0,0 C0,0 0,50 50,50';
    expect(getPointAtFraction(path, 0).tangent).toEqual({ x: 0, y: 1 });
    expect(getPointAtFraction('M0,0 C0,50 50,50 50,50', 1).tangent).toEqual({ x: 1, y: 0 });
    expect(getPointAtFraction('M0,0 C0,0 0,0 0,50', 0).tangent).toEqual({ x: 0, y: 1 });
  });

  it('has no direction on a path that is a point', () => {
    expect(getPointAtFraction('M 5,6L 5,6', 0.5)).toEqual({ point: { x: 5, y: 6 }, tangent: { x: 0, y: 0 } });
  });

  it('stays a number where a piece is too short to be measured', () => {
    expect(getPointAtFraction('M0,0 C0,0 0,0 1e-320,0', 0)).toEqual({ point: { x: 0, y: 0 }, tangent: { x: 1, y: 0 } });
  });
});

describe('getNearestPointOnPath', () => {
  it('lies on the path, and no other point of the path is nearer', () =>
    checkProperty(
      fc.property(builtInPath, arbitraries.position, fc.boolean(), (path, far, close) => {
        const position = close ? { x: far.x / 1e3, y: far.y / 1e3 } : far;
        const nearest = getNearestPointOnPath(path, position);
        const points = truePoints(path);
        expect(distanceToPolyline(nearest, samplePath(path, 0.001))).toBeLessThanOrEqual(0.001 + rounding);
        const best = Math.min(...points.map((point) => gap(point, position)));
        expect(gap(nearest, position)).toBeLessThanOrEqual(best + rounding);
      }),
      { numRuns: 300 },
    ));

  it('finds the ends, the inside of a segment and the bend', () => {
    const line = 'M 0,0L 100,0';
    expect(getNearestPointOnPath(line, { x: -10, y: 5 })).toEqual({ x: 0, y: 0 });
    expect(getNearestPointOnPath(line, { x: 130, y: 5 })).toEqual({ x: 100, y: 0 });
    expect(getNearestPointOnPath(line, { x: 40, y: 5 })).toEqual({ x: 40, y: 0 });
    expect(getNearestPointOnPath(curl, { x: -200, y: 60 }).y).toBeGreaterThan(30);
    const [bend] = getSmoothStepPath({ sourceX: 0, sourceY: 0, targetX: 100, targetY: 100, borderRadius: 50 });
    expect(getNearestPointOnPath(bend, { x: 0, y: 50 }).x).toBeGreaterThan(1);
    expect(getNearestPointOnPath('M3 4', { x: 9, y: 9 })).toEqual({ x: 3, y: 4 });
  });

  it('returns the end of a curve exactly', () => {
    expect(getNearestPointOnPath('M0,0 C50,0 50,60 100,60', { x: 300, y: 60 })).toEqual({ x: 100, y: 60 });
  });
});

describe('path data', () => {
  it('may have exponents, signs and any separators', () => {
    expect(getPathBounds('M1e2,-5 L+1.5e-1 .5')).toEqual({ x: 0.15, y: -5, width: 99.85, height: 5.5 });
  });

  it.each(['', 'L0 0', 'M', 'M1', 'M0 0L1', 'M0 0 H 10', 'M0 0 l 5 5', 'M0 0Q1 1', 'M0 0 5 5', 'MNaN,0L 1,1', 'M0 0Z'])(
    'refuses %j',
    (path) => {
      for (const measure of [
        getPathBounds,
        (data: string) => getPointAtFraction(data, 0),
        (data: string) => getNearestPointOnPath(data, { x: 0, y: 0 }),
        (data: string) => samplePath(data, 1),
      ]) {
        expect(() => measure(path)).toThrow('Cannot measure the path');
      }
    },
  );
});
