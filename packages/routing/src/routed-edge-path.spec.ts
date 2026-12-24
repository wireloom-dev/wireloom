import { Position, getPathCurves } from '@wireloom/kernel';
import { Crossings, withBridges, type RoutePoint } from './bridges';
import type { Point } from './shapes';
import { routedEdgePath } from './routed-edge-path';

const ends = {
  sourceX: 0,
  sourceY: 0,
  sourcePosition: Position.Right,
  targetX: 200,
  targetY: 100,
  targetPosition: Position.Left,
};
const path = (points: readonly RoutePoint[], borderRadius?: number) =>
  routedEdgePath({ ...ends, points, ...(borderRadius === undefined ? {} : { borderRadius }) })[0];

describe('routedEdgePath', () => {
  const corners = [
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ];

  it('draws the points with round corners', () => {
    expect(path(corners)).toBe('M0,0L95,0Q100,0 100,5L100,95Q100,100 105,100L200,100');
    expect(path(corners, 0)).toBe('M0,0L100,0Q100,0 100,0L100,100Q100,100 100,100L200,100');
  });

  it('makes a corner smaller where the next one is close', () => {
    expect(
      path([
        { x: 100, y: 0 },
        { x: 100, y: 4 },
        { x: 150, y: 4 },
        { x: 150, y: 100 },
      ]),
    ).toContain('L98,0Q100,0 100,2L100,2Q100,4 102,4');
  });

  it('draws a bridge upwards, in both directions', () => {
    const bridge = { x: 50, y: 0, bridge: 6 };
    expect(path([bridge, ...corners])).toContain('L44,0C44,-8 56,-8 56,0L95,0');
    const points: RoutePoint[] = [{ x: -50, y: 0, bridge: 6 }];
    const back = routedEdgePath({ ...ends, targetX: -200, targetY: 0, points })[0];
    expect(back).toBe('M0,0L-44,0C-44,-8 -56,-8 -56,0L-200,0');
    expect(getPathCurves(back).length).toBeGreaterThan(0);
  });

  it('draws slanting lines of another router as they are', () => {
    expect(path([{ x: 50, y: 50 }])).toBe('M0,0L50,50L200,100');
  });

  it('puts the label half way along the line, and says how far that is from the source', () => {
    const [, labelX, labelY, offsetX, offsetY] = routedEdgePath({ ...ends, points: corners });
    expect([labelX, labelY, offsetX, offsetY]).toEqual([100, 50, 100, 50]);
    const still = routedEdgePath({ ...ends, targetX: 0, targetY: 0, points: [] });
    expect(still.slice(1, 3)).toEqual([0, 0]);
  });

  it('draws the simple shape for an edge no router has seen', () => {
    expect(routedEdgePath(ends)[0]).toBe(path(corners));
    expect(routedEdgePath({ sourceX: 0, sourceY: 0, targetX: 0, targetY: 100 })[0]).toBe('M0,0L0,100');
  });
});

describe('withBridges', () => {
  const crossings = new Crossings();
  crossings.set(
    'wall',
    [
      { x: 50, y: -100 },
      { x: 50, y: 100 },
      { x: 80, y: 100 },
      { x: 80, y: -100 },
    ],
    new Set(),
  );
  const wall = (from: Point, to: Point) => crossings.across('e', from, to);

  it('puts bridges on a horizontal stretch in its own direction', () => {
    const line = [
      { x: 100, y: 0 },
      { x: 0, y: 0 },
    ];
    expect(withBridges(line, wall, 5, [])).toEqual([
      { x: 80, y: 0, bridge: 5 },
      { x: 50, y: 0, bridge: 5 },
    ]);
  });

  it('puts none where lines only touch, and none on a vertical stretch', () => {
    const line = [
      { x: 50, y: -200 },
      { x: 50, y: -100 },
      { x: 80, y: -100 },
      { x: 80, y: 300 },
    ];
    expect(withBridges(line, wall, 5, []).some(({ bridge }) => bridge !== undefined)).toBe(false);
  });

  it('makes a bridge smaller under a node', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 60, y: 0 },
    ];
    const node = { id: 'n', x: 0, y: -43, width: 100, height: 40 };
    expect(withBridges(line, wall, 5, [node])).toEqual([{ x: 50, y: 0, bridge: 3 }]);
  });
});
