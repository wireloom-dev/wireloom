import * as fc from 'fast-check';
import { searchLine, type SearchResult } from './grid-search';
import { referenceSearch } from './grid-search-reference.test-d';
import { checkProperty, endsOf, graphs, nodeOf } from './graphs.test-d';
import { exitsOf, rectAround, sidesOf, sourceOf, targetOf, type Exits, type Sides } from './shapes';

type Scene = readonly [exits: Exits, walls: readonly Sides[], area: Sides];

const RIGHT = { x: 1, y: 0 };
const LEFT = { x: -1, y: 0 };
const DOWN = { x: 0, y: 1 };
const UP = { x: 0, y: -1 };

const wall = (left: number, top: number, width: number, height: number): Sides => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const AREA = wall(0, 0, 200, 200);
const across: Exits = { from: { x: 20, y: 100 }, to: { x: 180, y: 100 }, out: RIGHT, into: RIGHT };
/** Four walls that leave no gap around a square of 20 with this middle. */
const cage = (x: number, y: number): Sides[] => [
  wall(x - 20, y - 20, 10, 40),
  wall(x + 10, y - 20, 10, 40),
  wall(x - 20, y - 20, 40, 10),
  wall(x - 20, y + 10, 40, 10),
];
/** Small walls on a diagonal, which give the grid two columns and two rows each. */
const dots = (count: number): Sides[] =>
  Array.from({ length: count }, (_, index) => wall(index * 4 + 1, index * 4 + 1, 1, 1));

const kindOf = ({ line, open }: SearchResult): 'line' | 'open' | 'closed' => (line ? 'line' : open ? 'open' : 'closed');

/** Whether the search gives the line of the reference, to the last bit and the sign of a zero. */
function compare(scene: Scene): SearchResult {
  const found = searchLine(...scene);
  expect(found).toEqual(referenceSearch(...scene));
  return found;
}

describe('searchLine finds the same as the reference', () => {
  // Few places, so that walls touch, ends are on and in walls, and many ways are as short. The scales round.
  const place = fc.oneof(
    { weight: 1, arbitrary: fc.constant(-0) },
    { weight: 12, arbitrary: fc.integer({ max: 21, min: -1 }) },
  );
  const size = fc.nat(9);
  const direction = fc.constantFrom(RIGHT, LEFT, DOWN, UP);
  const point = fc.record({ x: place, y: place });
  const scenes = fc
    .record({
      from: point,
      to: point,
      out: direction,
      into: direction,
      walls: fc.array(fc.tuple(place, place, size, size), { maxLength: 24 }),
      isCaged: fc.constantFrom('', '', '', 'from', 'to'),
      area: fc.oneof(
        { weight: 9, arbitrary: fc.constant<[number, number, number, number]>([0, 0, 20, 20]) },
        { weight: 1, arbitrary: fc.tuple(place, place, fc.integer({ min: -2, max: 20 }), size) },
      ),
      scale: fc.constantFrom(10, 0.1, 1 / 3),
    })
    .map(({ from, to, out, into, walls, isCaged, area, scale }): Scene => {
      const scaled = (sides: Sides): Sides => ({
        left: sides.left * scale,
        top: sides.top * scale,
        right: sides.right * scale,
        bottom: sides.bottom * scale,
      });
      const middle = isCaged === 'from' ? from : to;
      const bars = [
        wall(middle.x - 2, middle.y - 2, 1, 4),
        wall(middle.x + 1, middle.y - 2, 1, 4),
        wall(middle.x - 2, middle.y - 2, 4, 1),
        wall(middle.x - 2, middle.y + 1, 4, 1),
      ];
      return [
        {
          from: { x: from.x * scale, y: from.y * scale },
          to: { x: to.x * scale, y: to.y * scale },
          out,
          into,
        },
        [...walls.map((sides) => wall(...sides)), ...(isCaged ? bars : [])].map(scaled),
        scaled(wall(...area)),
      ];
    });

  it('in 4,000 random scenes, with a line, without one and with an end that is closed in', async () => {
    const kinds = { line: 0, open: 0, closed: 0 };
    await checkProperty(
      fc.property(scenes, (scene) => {
        kinds[kindOf(compare(scene))] += 1;
      }),
      4000,
    );
    // Otherwise the scenes would not show much.
    expect(Math.min(...Object.values(kinds))).toBeGreaterThan(200);
  });

  it('for the edges of 300 random graphs, at each distance the router tries', async () => {
    let searches = 0;
    await checkProperty(
      fc.property(graphs(), (graph) => {
        for (const { source, target, sides } of graph.edges) {
          const [start, end] = [nodeOf(graph, source), nodeOf(graph, target)];
          const ends = endsOf(start, end, sides);
          const area = rectAround([sourceOf(ends), targetOf(ends)], 200);
          for (const distance of [20, 10, 5]) {
            const walls = graph.nodes.map((node) => sidesOf(node, distance));
            compare([exitsOf(ends, distance, start, end), walls, sidesOf(area, -distance)]);
            searches += 1;
          }
        }
      }),
      300,
    );
    expect(searches).toBeGreaterThan(2800);
  });

  it.each<[string, Scene, ReturnType<typeof kindOf>]>([
    ['nothing in the way', [across, [], AREA], 'line'],
    [
      'walls that touch, above and below as long',
      [across, [wall(80, 60, 20, 80), wall(100, 60, 20, 80)], AREA],
      'line',
    ],
    ['two walls with a gap of no width', [across, [wall(80, 0, 20, 100), wall(80, 100, 20, 100)], AREA], 'line'],
    ['a wall through the whole area', [across, [wall(80, -10, 20, 220)], AREA], 'open'],
    ['the start inside of a wall', [across, [wall(10, 90, 40, 20)], AREA], 'closed'],
    ['the end inside of a wall', [across, [wall(150, 90, 40, 20)], AREA], 'closed'],
    ['the start closed in', [across, cage(20, 100), AREA], 'closed'],
    ['the end closed in', [{ ...across, to: { x: 170, y: 100 } }, cage(170, 100), AREA], 'closed'],
    ['both ends at one place', [{ ...across, to: across.from }, [], AREA], 'line'],
    ['the start outside of the area', [{ ...across, from: { x: 20, y: 300 } }, [], AREA], 'open'],
    ['the end outside of the area', [{ ...across, to: { x: 300, y: 300 } }, [], AREA], 'open'],
    [
      'an area of no width',
      [{ ...across, to: { x: 0, y: 200 }, from: { x: 0, y: 0 } }, [], wall(0, 0, 0, 200)],
      'line',
    ],
    ['an area of less than no width', [across, [], wall(0, 0, -10, 200)], 'line'],
    ['a zero with a sign', [{ ...across, from: { x: -0, y: -0 } }, [], AREA], 'line'],
  ])('with %s', (_, scene, kind) => {
    expect(kindOf(compare(scene))).toBe(kind);
  });

  it('up to the limit of the grid, and beyond it', () => {
    const corners: Exits = { from: { x: 0, y: 0 }, to: { x: 1000, y: 1000 }, out: RIGHT, into: RIGHT };
    // The two ends, the middle and two for each wall: 499 lines each way, then 501.
    const area = wall(0, 0, 1000, 1000);
    expect(kindOf(compare([corners, dots(248), area]))).toBe('line');
    expect(compare([corners, dots(249), area])).toEqual({ open: true });
  });
});

describe('the memory of searchLine', () => {
  const large: Scene = [{ ...across, to: { x: 1900, y: 1900 } }, dots(200), wall(0, 0, 2000, 2000)];
  const small: Scene = [across, [wall(80, 60, 20, 80)], AREA];

  it('does not carry anything from one search to the next, whatever their sizes are', () => {
    const outside: Scene = [{ ...across, from: { x: 20, y: 300 } }, [], AREA];
    const closed: Scene = [across, cage(20, 100), AREA];
    for (const scene of [small, large, small, outside, closed, outside, small, large, outside, small]) compare(scene);
  });

  it('is not shared by a search that begins inside of another one', () => {
    const inside: Scene = [across, [wall(-10, -10, 220, 220)], AREA];
    // Leaves memory that is enough for both.
    searchLine(...small);
    let inner: SearchResult | undefined;
    const [exits, [first, ...others], area] = small;
    if (!first) throw new Error('There is no wall.');
    let reads = 0;
    const walls = [
      ...others,
      {
        ...first,
        get left() {
          reads += 1;
          // Not while the lines are collected, but when the outer search writes down its walls.
          if (reads === 2) inner = searchLine(...inside);
          return first.left;
        },
      },
    ];
    expect(searchLine(exits, walls, area)).toEqual(referenceSearch(...small));
    expect(inner).toEqual({ open: false });
  });

  it('is there for the next search, except when it is large', () => {
    const made: number[] = [];
    const Original = Int32Array;
    vi.stubGlobal(
      'Int32Array',
      new Proxy(Original, {
        construct(target, args: unknown[], newTarget) {
          if (typeof args[0] === 'number') made.push(args[0]);
          return Reflect.construct(target, args, newTarget) as object;
        },
      }),
    );
    try {
      searchLine(...large);
      made.length = 0;
      searchLine(...small);
      searchLine(...small);
      expect(made).toHaveLength(1);
      searchLine(...large);
      searchLine(...large);
      expect(made).toHaveLength(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
