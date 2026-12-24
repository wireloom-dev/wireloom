/* The graphs and the checks of the tests in this folder. */
import * as fc from 'fast-check';
import { Position, type EdgeEndpoints, type Rect, type XYPosition } from '@wireloom/kernel';
import type { EdgeRouter, RouteObstacle } from './edge-router';
import { RouteBook, type EdgeSpec } from './route-book';
import { crosses, sidesOf, type Point } from './shapes';

/** Runs a property with the seed of this repository, so that a failure repeats. */
export const checkProperty = <Ts>(property: Parameters<typeof fc.assert<Ts>>[0], numRuns = 100): Promise<void> =>
  fc.assert(property, { seed: 0x1f10, numRuns });

/** An edge of a test graph: the nodes by their index, and the sides it leaves and enters. */
export interface TestEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly sides: readonly [Position, Position];
}

export interface TestGraph {
  readonly nodes: readonly RouteObstacle[];
  readonly edges: readonly TestEdge[];
}

const side = fc.constantFrom(Position.Left, Position.Right, Position.Top, Position.Bottom);

/**
 * Nodes in a loose grid with at least 40 between two of them, and edges between any two of them. There is a way
 * for every edge.
 */
export const graphs = ({ edges = 12 }: { readonly edges?: number } = {}): fc.Arbitrary<TestGraph> =>
  fc
    .uniqueArray(
      fc.record({
        cell: fc.nat(35),
        dx: fc.nat(60),
        dy: fc.nat(60),
        width: fc.integer({ min: 20, max: 150 }),
        height: fc.integer({ min: 20, max: 80 }),
      }),
      { minLength: 2, maxLength: 24, selector: ({ cell }) => cell },
    )
    .chain((cells) => {
      const nodes = cells.map(({ cell, dx, dy, width, height }) => ({
        id: `n${String(cell)}`,
        x: (cell % 6) * 250 + dx,
        y: Math.floor(cell / 6) * 180 + dy,
        width,
        height,
      }));
      const id = fc.constantFrom(...nodes.map((node) => node.id));
      return fc
        .array(
          fc
            .record({ source: id, target: id, sides: fc.tuple(side, side) })
            .filter(({ source, target }) => source !== target),
          { minLength: 1, maxLength: edges },
        )
        .map((list) => ({ nodes, edges: list.map((edge, index) => ({ ...edge, id: `e${String(index)}` })) }));
    });

const middleOf = ({ x, y, width, height }: Readonly<Rect>, at: Position): XYPosition => ({
  x: at === Position.Left ? x : at === Position.Right ? x + width : x + width / 2,
  y: at === Position.Top ? y : at === Position.Bottom ? y + height : y + height / 2,
});

/** Where an edge starts and ends, in the middle of the sides. */
export function endsOf(source: Readonly<Rect>, target: Readonly<Rect>, [out, into]: TestEdge['sides']): EdgeEndpoints {
  const [start, end] = [middleOf(source, out), middleOf(target, into)];
  return {
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
    sourcePosition: out,
    targetPosition: into,
  };
}

export const nodeOf = ({ nodes }: TestGraph, id: string): RouteObstacle => {
  const node = nodes.find((one) => one.id === id);
  if (!node) throw new Error(`There is no node ${id}.`);
  return node;
};

export const specOf = (graph: TestGraph, edge: TestEdge, router: EdgeRouter): EdgeSpec => ({
  source: edge.source,
  target: edge.target,
  ends: endsOf(nodeOf(graph, edge.source), nodeOf(graph, edge.target), edge.sides),
  router,
  passes: [],
});

/** The whole line of an edge. */
export const lineOf = (ends: Readonly<EdgeEndpoints>, points: readonly Point[]): Point[] => [
  { x: ends.sourceX, y: ends.sourceY },
  ...points,
  { x: ends.targetX, y: ends.targetY },
];

export const segmentsOf = (line: readonly Point[]): (readonly [Point, Point])[] =>
  line.slice(1).map((to, index) => [line[index] ?? to, to] as const);

export const isOrthogonal = (line: readonly Point[]): boolean =>
  segmentsOf(line).every(([a, b]) => a.x === b.x || a.y === b.y);

/** The nodes a line goes through. */
export const crossedBy = (line: readonly Point[], nodes: readonly RouteObstacle[]): string[] =>
  nodes.filter((node) => segmentsOf(line).some(([a, b]) => crosses(a, b, sidesOf(node)))).map(({ id }) => id);

/** The routes of a graph, computed from nothing. */
export function routesOf(
  graph: TestGraph,
  router: EdgeRouter,
  { gap = 10, bridge = 5 }: { readonly gap?: number; readonly bridge?: number } = {},
): RouteBook {
  const book = bookOf(() => graph, { gap, bridge });
  for (const edge of graph.edges) book.set(edge.id, specOf(graph, edge, router));
  settleAll(book);
  return book;
}

export const bookOf = (
  graph: () => TestGraph,
  { gap = 10, bridge = 5 }: { readonly gap?: number; readonly bridge?: number } = {},
): RouteBook =>
  new RouteBook({
    gap,
    bridge,
    obstacle: (id) => graph().nodes.find((node) => node.id === id),
    obstaclesIn: ({ x, y, width, height }) =>
      graph().nodes.filter(
        (node) => node.x < x + width && node.x + node.width > x && node.y < y + height && node.y + node.height > y,
      ),
    onError: (error) => {
      throw error;
    },
  });

/** Routes what is due, as far as the routers answer at once. */
export function settleAll(book: RouteBook): string[] {
  for (const id of [...book.due]) {
    const answer = book.ask(id);
    if (answer && !(answer instanceof Promise)) book.answered(id, answer);
  }
  return book.settle();
}
