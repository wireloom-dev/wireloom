import type { Rect } from '@wireloom/kernel';
import type { EdgeRoute, EdgeRouter, RouteObstacle, RouteRequest } from './edge-router';
import { searchLine } from './grid-search';
import {
  OUTWARD,
  cornersOf,
  crosses,
  exitsOf,
  lineThrough,
  plainCorners,
  rectAround,
  sidesOf,
  simplestLine,
  sourceOf,
  targetOf,
  type Point,
  type Sides,
} from './shapes';

/** How `orthogonalRouter()` finds its ways. */
export interface OrthogonalRouterOptions {
  /**
   * The space between an edge and the nodes it goes around, and how far it goes straight on out of its handles. Where
   * two nodes are closer together than twice as much, an edge between them has less.
   *
   * @default 20
   */
  readonly clearance?: number;
}

/** Whether the inside of a node contains a point. */
const covers = (node: RouteObstacle, { x, y }: Point): boolean => {
  const { left, top, right, bottom } = sidesOf(node);
  return x > left && x < right && y > top && y < bottom;
};

/** Whether the two handles look at each other along one line. */
function areFacing(request: RouteRequest): boolean {
  const out = OUTWARD[request.sourcePosition];
  const back = OUTWARD[request.targetPosition];
  const x = request.targetX - request.sourceX;
  const y = request.targetY - request.sourceY;
  return out.x === -back.x && out.y === -back.y && Math.sign(x) === out.x && Math.sign(y) === out.y;
}

function findRoute(request: RouteRequest, clearance: number): EdgeRoute | null {
  const start = sourceOf(request);
  const end = targetOf(request);
  const source = request.obstacles.find(({ id }) => id === request.source);
  const target = request.obstacles.find(({ id }) => id === request.target);
  const others = request.obstacles.filter(
    // Nobody can go around a node that lies on the end of the edge.
    (node) => node !== source && node !== target && !covers(node, start) && !covers(node, end),
  );
  const wallsAt = (distance: number): Sides[] =>
    [source, target, ...others].flatMap((node) => (node ? [sidesOf(node, distance)] : []));
  const nearby = (points: readonly Point[]): Rect => rectAround(lineThrough(request, points), clearance);

  if (areFacing(request) && others.every((node) => !crosses(start, end, sidesOf(node, clearance / 2)))) {
    return { points: [], area: nearby([]) };
  }

  // The simple shapes first. They need no search, and depend on nothing but what is close to them.
  const { from, to } = exitsOf(request, clearance, source, target);
  for (const distance of [clearance, clearance / 2]) {
    const line = simplestLine(exitsOf(request, distance, source, target), wallsAt(distance));
    // What was in the way at the full distance may leave again, so the area is the one of that distance.
    if (line) return { points: cornersOf(lineThrough(request, line)), area: nearby([from, to]) };
  }

  let open = false;
  for (const distance of [clearance, clearance / 2, clearance / 4]) {
    const exits = exitsOf(request, distance, source, target);
    // A node beyond the area is not known, so the line stays away from the border.
    const result = searchLine(exits, wallsAt(distance), sidesOf(request.area, -distance));
    if (result.line) return { points: cornersOf(lineThrough(request, result.line)) };
    open ||= result.open;
  }
  // An end that is closed in stays closed in, however far one looks.
  return open ? null : { points: plainCorners(request, clearance, source, target) };
}

/**
 * Leads edges around nodes, in horizontal and vertical stretches.
 *
 * It takes the way with the fewest corners among a few simple shapes when one is free, and searches the shortest one
 * otherwise. When there is no way, because an end is closed in or covered by another node, the edge goes straight
 * through what cannot be avoided.
 *
 * @param options - how much space to leave
 *
 * @example
 * ```ts
 * provideWireloom(withEdgeRouting({ routed: orthogonalRouter({ clearance: 12 }) }));
 * ```
 */
export function orthogonalRouter({ clearance = 20 }: OrthogonalRouterOptions = {}): EdgeRouter {
  return { route: (request) => findRoute(request, clearance) };
}
