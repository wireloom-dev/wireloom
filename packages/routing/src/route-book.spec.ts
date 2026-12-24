import * as fc from 'fast-check';
import { Position, getPointAtFraction } from '@wireloom/kernel';
import {
  bookOf,
  checkProperty,
  crossedBy,
  endsOf,
  graphs,
  isOrthogonal,
  lineOf,
  nodeOf,
  routesOf,
  segmentsOf,
  settleAll,
  specOf,
  type TestGraph,
} from './graphs.test-d';
import { routedEdgePath } from './routed-edge-path';
import { orthogonalRouter } from './orthogonal-router';
import type { RouteBook } from './route-book';
import { sidesOf, type Point } from './shapes';

const router = orthogonalRouter();

const linesOf = (graph: TestGraph, book: RouteBook): Map<string, Point[]> =>
  new Map(
    graph.edges.map((edge) => [
      edge.id,
      lineOf(endsOf(nodeOf(graph, edge.source), nodeOf(graph, edge.target), edge.sides), book.points(edge.id) ?? []),
    ]),
  );

/** What two segments on the same line have in common. */
function sharedPart([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]): Point[] {
  const axis = a.x === b.x && c.x === d.x && a.x === c.x ? 'y' : a.y === b.y && c.y === d.y && a.y === c.y ? 'x' : null;
  if (!axis) return [];
  const from = Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis]));
  const to = Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis]));
  return from < to ? [from, to].map((value) => ({ ...a, [axis]: value })) : [];
}

/** The pairs of edges that share a part of their line which is not close to one of their handles. */
function sharedStretches(graph: TestGraph, book: RouteBook, near: number): string[] {
  const lines = [...linesOf(graph, book)];
  return lines.flatMap(([one, line], index) =>
    lines.slice(index + 1).flatMap(([two, other]) => {
      const handles = [line[0], line.at(-1), other[0], other.at(-1)];
      const isNear = (part: readonly Point[]): boolean =>
        handles.some(
          (handle) =>
            handle && part.every(({ x, y }) => Math.max(Math.abs(x - handle.x), Math.abs(y - handle.y)) <= near),
        );
      return segmentsOf(line).flatMap((a) =>
        segmentsOf(other).flatMap((b) => {
          const part = sharedPart(a, b);
          return part.length > 0 && !isNear(part) ? [`${one} ${two} ${JSON.stringify(part)}`] : [];
        }),
      );
    }),
  );
}

describe('RouteBook', () => {
  it('draws every edge clear of the nodes, round corners and bridges included', async () => {
    await checkProperty(
      fc.property(graphs(), (graph) => {
        const book = routesOf(graph, router);
        for (const edge of graph.edges) {
          const ends = endsOf(nodeOf(graph, edge.source), nodeOf(graph, edge.target), edge.sides);
          const [path] = routedEdgePath({ ...ends, points: book.points(edge.id) ?? [] });
          const inside = Array.from({ length: 51 }, (_, step) => getPointAtFraction(path, step / 50).point).filter(
            ({ x, y }) =>
              // The path is written with two decimals.
              graph.nodes.some((node) => {
                const { left, top, right, bottom } = sidesOf(node, -0.02);
                return x > left && x < right && y > top && y < bottom;
              }),
          );
          expect(inside, path).toEqual([]);
        }
      }),
      20,
    );
  });

  it('puts one bridge on each crossing of two edges, on the horizontal one', async () => {
    await checkProperty(
      fc.property(graphs(), (graph) => {
        const lines = [...linesOf(graph, routesOf(graph, router))];
        for (const [one, line] of lines) {
          for (const [two, other] of lines) {
            if (one === two) continue;
            for (const [a, b] of segmentsOf(line.filter((point) => !('bridge' in point)))) {
              for (const [c, d] of segmentsOf(other)) {
                const isCrossing =
                  a.y === b.y &&
                  c.x === d.x &&
                  Math.abs(a.x - c.x) + Math.abs(b.x - c.x) === Math.abs(a.x - b.x) &&
                  Math.abs(c.y - a.y) + Math.abs(d.y - a.y) === Math.abs(c.y - d.y) &&
                  Math.min(Math.abs(a.x - c.x), Math.abs(b.x - c.x), Math.abs(c.y - a.y), Math.abs(d.y - a.y)) > 1;
                if (!isCrossing) continue;
                expect(line, `${one} over ${two}`).toContainEqual(
                  expect.objectContaining({ x: c.x, y: a.y, bridge: expect.any(Number) as number }),
                );
                expect(other).not.toContainEqual(
                  expect.objectContaining({ x: c.x, y: a.y, bridge: expect.any(Number) as number }),
                );
              }
            }
          }
        }
      }),
    );
  });

  it('answers for every place of the nodes, on top of each other and of the ends as well', async () => {
    const place = fc.record({
      x: fc.integer({ min: 0, max: 300 }),
      y: fc.integer({ min: 0, max: 300 }),
      width: fc.integer({ min: 1, max: 200 }),
      height: fc.integer({ min: 1, max: 200 }),
    });
    const side = fc.constantFrom(Position.Left, Position.Right, Position.Top, Position.Bottom);
    await checkProperty(
      fc.property(
        fc.array(place, { minLength: 2, maxLength: 8 }),
        fc.array(fc.tuple(fc.nat(1), fc.nat(1), side, side), { minLength: 1, maxLength: 4 }),
        (places, list) => {
          const graph: TestGraph = {
            nodes: places.map((rect, index) => ({ ...rect, id: `n${String(index)}` })),
            edges: list.map(([source, target, out, into], index) => ({
              id: `e${String(index)}`,
              source: `n${String(source)}`,
              target: `n${String(target)}`,
              sides: [out, into] as const,
            })),
          };
          for (const line of linesOf(graph, routesOf(graph, router)).values()) {
            expect(isOrthogonal(line)).toBe(true);
            expect(line.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
          }
        },
      ),
      300,
    );
  });

  it('leads no edge through a node, and draws horizontal and vertical segments only', async () => {
    await checkProperty(
      fc.property(graphs(), (graph) => {
        const book = routesOf(graph, router);
        for (const [id, line] of linesOf(graph, book)) {
          expect(isOrthogonal(line), id).toBe(true);
          expect(crossedBy(line, graph.nodes), id).toEqual([]);
        }
      }),
      150,
    );
  });

  it('draws edges side by side that would share a segment', async () => {
    await checkProperty(
      fc.property(graphs({ edges: 8 }), (graph) => {
        expect(sharedStretches(graph, routesOf(graph, router), 50)).toEqual([]);
      }),
      300,
    );
  });

  it('says the same whatever the order of the nodes and edges', async () => {
    await checkProperty(
      fc.property(graphs(), (graph) => {
        const turned = { nodes: [...graph.nodes].reverse(), edges: [...graph.edges].reverse() };
        const [one, two] = [routesOf(graph, router), routesOf(turned, router)];
        for (const { id } of graph.edges) expect(two.points(id), id).toEqual(one.points(id));
      }),
    );
  });

  it('says the same after a move as when it computes everything again', async () => {
    await checkProperty(
      fc.property(
        graphs(),
        fc.array(
          fc.record({
            node: fc.nat(),
            x: fc.integer({ min: -100, max: 1500 }),
            y: fc.integer({ min: -100, max: 1100 }),
          }),
          {
            minLength: 1,
            maxLength: 4,
          },
        ),
        (start, moves) => {
          let graph = start;
          const book = bookOf(() => graph);
          for (const edge of graph.edges) book.set(edge.id, specOf(graph, edge, router));
          settleAll(book);
          for (const { node, x, y } of moves) {
            const before = graph.nodes[node % graph.nodes.length];
            if (!before) throw new Error('The graph has no nodes.');
            const after = { ...before, x, y };
            graph = { ...graph, nodes: graph.nodes.map((one) => (one === before ? after : one)) };
            book.touch(before);
            book.touch(after);
            for (const edge of graph.edges) book.set(edge.id, specOf(graph, edge, router));
            settleAll(book);
          }
          const fresh = routesOf(graph, router);
          for (const { id } of graph.edges) expect(book.points(id), id).toEqual(fresh.points(id));
        },
      ),
      60,
    );
  });
});
