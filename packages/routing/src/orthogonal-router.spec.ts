import { Position } from '@wireloom/kernel';
import type { EdgeRoute, RouteObstacle, RouteRequest } from './edge-router';
import { searchLine } from './grid-search';
import { crossedBy, isOrthogonal, lineOf } from './graphs.test-d';
import { orthogonalRouter } from './orthogonal-router';
import { plainCorners } from './shapes';

const box = (id: string, x: number, y: number, width = 100, height = 40): RouteObstacle => ({
  id,
  x,
  y,
  width,
  height,
});

/** An edge from the right side of `a` to the left side of `b`, which is 400 to the right. */
const request = (others: readonly RouteObstacle[] = [], more: Partial<RouteRequest> = {}): RouteRequest => ({
  id: 'e',
  source: 'a',
  target: 'b',
  sourceX: 100,
  sourceY: 20,
  sourcePosition: Position.Right,
  targetX: 500,
  targetY: 20,
  targetPosition: Position.Left,
  obstacles: [box('a', 0, 0), box('b', 500, 0), ...others],
  area: { x: -200, y: -200, width: 1000, height: 440 },
  ...more,
});
/** The answer, which this router gives at once. */
const route = (asked: RouteRequest, clearance?: number): EdgeRoute | null =>
  orthogonalRouter(clearance === undefined ? {} : { clearance }).route(asked) as EdgeRoute | null;
const line = (asked: RouteRequest) => lineOf(asked, route(asked)?.points ?? []);

describe('orthogonalRouter', () => {
  it('goes straight when nothing is in the way, and depends on what is close to the line only', () => {
    expect(route(request([box('far', 250, 60)]))).toEqual({
      points: [],
      area: { x: 80, y: 0, width: 440, height: 40 },
    });
  });

  it('turns twice for nodes at different heights, in the middle', () => {
    expect(route(request([], { targetY: 120, obstacles: [box('a', 0, 0), box('b', 500, 100)] }))?.points).toEqual([
      { x: 300, y: 20 },
      { x: 300, y: 120 },
    ]);
  });

  it('turns elsewhere when the middle is not free', () => {
    const asked = request([box('o', 260, 50, 80, 30)], {
      targetY: 120,
      obstacles: [box('a', 0, 0), box('b', 500, 100), box('o', 260, 50, 80, 30)],
    });
    const way = line(asked);
    expect(way).toHaveLength(4);
    expect(crossedBy(way, asked.obstacles)).toEqual([]);
  });

  it.each([
    [20, 20],
    [8, 8],
  ])('goes around a node, %i away from it', (clearance, distance) => {
    const asked = request([box('o', 250, 0, 100, 60)]);
    expect(route(asked, clearance)?.points.map(({ y }) => y)).toContain(-distance);
    expect(crossedBy(line(asked), asked.obstacles)).toEqual([]);
  });

  it('goes through a gap that is narrower than twice the clearance', () => {
    const wall = [box('top', 280, -2000, 40, 1995), box('bottom', 280, 11, 40, 2000)];
    const asked = request(wall, { sourceY: 30, targetY: 30, area: { x: -100, y: -100, width: 800, height: 300 } });
    const way = line(asked);
    expect(way.some(({ y }) => y > -5 && y < 11)).toBe(true);
    expect(crossedBy(way, asked.obstacles)).toEqual([]);
  });

  it('asks for a larger area when the way out is beyond this one', () => {
    const wall = box('wall', 280, -500, 40, 1000);
    expect(route(request([wall]))).toBeNull();
    const asked = request([wall], { area: { x: -600, y: -600, width: 1700, height: 1300 } });
    expect(crossedBy(line(asked), asked.obstacles)).toEqual([]);
  });

  it('goes straight through a wall around one of its ends, and says so at once', () => {
    const cage = [
      box('w1', 400, -100, 20, 240),
      box('w2', 680, -100, 20, 240),
      box('w3', 400, -100, 300, 20),
      box('w4', 400, 120, 300, 20),
    ];
    expect(route(request(cage))?.points).toEqual([]);
  });

  it('ignores a node that lies on top of one of its ends', () => {
    expect(route(request([box('lid', 80, 0, 60, 60)]))?.points).toEqual([]);
  });

  it('leaves a handle on its side of the node, also when the other node is behind it', () => {
    const asked = request([], {
      targetX: -300,
      targetPosition: Position.Left,
      obstacles: [box('a', 0, 0), box('b', -300, 0)],
      area: { x: -600, y: -300, width: 1000, height: 600 },
    });
    const way = line(asked);
    expect(way[1]?.x).toBeGreaterThan(100);
    expect(way.at(-2)?.x).toBeLessThan(-300);
    expect(isOrthogonal(way)).toBe(true);
    expect(crossedBy(way, asked.obstacles)).toEqual([]);
  });

  it('leads an edge from a node to itself around it', () => {
    const asked = request([], { target: 'a', targetX: 0, obstacles: [box('a', 0, 0)] });
    const way = line(asked);
    expect(way.length).toBeGreaterThan(4);
    expect(crossedBy(way, asked.obstacles)).toEqual([]);
  });

  it('leaves a handle inside of its node on the side it looks at', () => {
    const asked = request([box('o', 250, 0, 100, 60)], { sourceX: 50 });
    const others = asked.obstacles.filter(({ id }) => id !== 'a');
    const [, first] = line(asked);
    expect(first?.y).toBe(20);
    expect(first?.x).toBeGreaterThan(100);
    expect(crossedBy(line(asked), others)).toEqual([]);
  });

  it('does not search a grid that is too large for a frame', () => {
    const many = Array.from({ length: 300 }, (_, index) => box(`n${String(index)}`, index * 7, index * 5, 3, 3));
    const area = { left: -100, top: -100, right: 9000, bottom: 9000 };
    const exits = { from: { x: -50, y: 0 }, to: { x: 8000, y: 0 }, out: { x: 1, y: 0 }, into: { x: 1, y: 0 } };
    const walls = many.map(({ x, y }) => ({ left: x, top: y, right: x + 3, bottom: y + 3 }));
    expect(searchLine(exits, walls, area)).toEqual({ open: true });
  });
});

describe('plainCorners', () => {
  it.each(Object.values(Position).flatMap((from) => Object.values(Position).map((to) => [from, to] as const)))(
    'joins %s and %s at right angles, out of the first side and into the second',
    (sourcePosition, targetPosition) => {
      for (const [targetX, targetY] of [
        [300, 200],
        [-300, 200],
        [0, 0],
        [0, 300],
        [300, 0],
      ] as const) {
        const ends = { sourceX: 0, sourceY: 0, sourcePosition, targetX, targetY, targetPosition };
        expect(isOrthogonal(lineOf(ends, plainCorners(ends, 20)))).toBe(true);
      }
    },
  );
});
