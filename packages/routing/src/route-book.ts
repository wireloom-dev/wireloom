import { GridIndex, getBoundsOfRects, type EdgeEndpoints, type Rect } from '@wireloom/kernel';
import { Crossings, withBridges, type RoutePoint } from './bridges';
import type { EdgeRoute, EdgeRouter, RouteObstacle, RouteRequest } from './edge-router';
import { Lanes, SPACE, reachOf, type Line } from './separate';
import { cornersOf, followEnds, isSame, lineThrough, plainCorners, rectAround, type Point } from './shapes';

/** An edge that wants a way. */
export interface EdgeSpec {
  readonly source: string;
  readonly target: string;
  readonly ends: Readonly<EdgeEndpoints>;
  readonly router: EdgeRouter;
  /** The nodes around its ends, such as the groups they are in, which it cannot avoid. */
  readonly passes: readonly string[];
}

/** What the book needs to know from outside. */
export interface RouteBookOptions {
  /** The distance between two edges side by side. */
  readonly gap: number;
  /** The radius of a bridge, 0 for none. */
  readonly bridge: number;
  /** A node, as far as edges go around it. */
  readonly obstacle: (id: string) => RouteObstacle | undefined;
  /** The nodes that overlap an area. */
  readonly obstaclesIn: (area: Readonly<Rect>) => readonly RouteObstacle[];
  /** Hears of an error of a router. Its edge is drawn as if nothing were in its way. */
  readonly onError: (error: unknown, router: EdgeRouter) => void;
}

/** An answer of a router, and what it was an answer to. */
export interface Answer {
  readonly spec: EdgeSpec;
  readonly route: EdgeRoute;
  readonly obstacles: readonly RouteObstacle[];
  /** The area the router has seen. */
  readonly area: Readonly<Rect>;
}

interface Entry {
  spec: EdgeSpec;
  /** The way of the router. */
  line?: Line;
  /** The line with its ends beside the others. */
  placed?: readonly Point[];
  /** The points for the path function. */
  points?: readonly RoutePoint[];
}

/** How far around an edge its router looks, one after the other until it finds a way. */
const REACHES = [100, 400, 1600, 6400];
const sameSpec = (a: EdgeSpec, b: EdgeSpec): boolean =>
  a.source === b.source &&
  a.target === b.target &&
  a.router === b.router &&
  isSame(a.ends, b.ends) &&
  isSame(a.passes, b.passes);

/** Whether two lists of points say the same. */
export const samePoints = (a: readonly RoutePoint[], b: readonly RoutePoint[]): boolean =>
  a.length === b.length && a.every((one, index) => isSame(one, b[index] ?? one));

/**
 * Keeps the ways of the edges and finds out which of them a change concerns. It knows nothing of the flow.
 *
 * What it says of an edge depends on where the nodes and the edges are now, and not on how they came there. So the
 * places from before a change bring back the points from before it.
 */
export class RouteBook {
  private readonly entries = new Map<string, Entry>();
  /** What the way of each edge depends on. */
  private readonly areas = new GridIndex<null>();
  /** The lines beside each other. */
  private readonly lanes: Lanes;
  private readonly crossings = new Crossings();
  /** The edges that need a way. */
  readonly due = new Set<string>();
  /** The edges that cross one that has changed. */
  private readonly touched = new Set<string>();
  /** How close to a line a node has an influence on how it is drawn. */
  private readonly reach: number;

  constructor(private readonly options: RouteBookOptions) {
    this.lanes = new Lanes(options.gap);
    this.reach = Math.max(reachOf(options.gap) + SPACE, options.bridge);
  }

  /** The edges in the book. */
  ids(): Iterable<string> {
    return this.entries.keys();
  }

  /** The points of an edge, `undefined` for one that is not in the book or has no way yet. */
  points(id: string): readonly RoutePoint[] | undefined {
    return this.entries.get(id)?.points;
  }

  /** Something has come, gone or changed here. */
  touch(area: Readonly<Rect>): void {
    for (const { id } of this.areas.search(area, true)) this.due.add(id);
  }

  /** Writes an edge into the book, or takes it out. */
  set(id: string, spec: EdgeSpec | undefined): void {
    const entry = this.entries.get(id);
    if (entry && spec && sameSpec(entry.spec, spec)) return;
    if (!spec) {
      if (!entry) return;
      this.lanes.set(id, undefined);
      this.areas.remove(id);
      this.crossings.set(id, [], this.touched);
      this.entries.delete(id);
      this.due.delete(id);
      return;
    }
    if (entry) entry.spec = spec;
    else this.entries.set(id, { spec });
    this.due.add(id);
  }

  /**
   * Asks the router of an edge, with more of its surroundings each time it finds no way. The edge is not due any more,
   * unless something changes before the answer is there.
   */
  ask(id: string): Answer | Promise<Answer> | undefined {
    const spec = this.entries.get(id)?.spec;
    this.due.delete(id);
    return spec && this.askWithin(id, spec, 0);
  }

  private askWithin(id: string, spec: EdgeSpec, attempt: number): Answer | Promise<Answer> {
    const { source, target, ends, router, passes } = spec;
    const { obstacle, obstaclesIn, onError } = this.options;
    const [from, to] = [source, target].map((node) => (passes.includes(node) ? undefined : obstacle(node)));
    // An edge may have to go all around the nodes it joins.
    const spread = [from, to].flatMap((node) =>
      node ? [node, { x: node.x + node.width, y: node.y + node.height }] : [],
    );
    const area = rectAround(lineThrough(ends, spread), REACHES[attempt]);
    const obstacles = obstaclesIn(area).filter((node) => !passes.includes(node.id));
    const answer = (route?: EdgeRoute): Answer => ({
      spec,
      route: route ?? { points: plainCorners(ends, undefined, from, to) },
      obstacles,
      area,
    });
    const answered = (route: EdgeRoute | null): Answer | Promise<Answer> =>
      route || attempt === REACHES.length - 1 ? answer(route ?? undefined) : this.askWithin(id, spec, attempt + 1);
    const failed = (error: unknown): Answer => {
      onError(error, router);
      return answer();
    };
    const request: RouteRequest = { ...ends, id, source, target, obstacles, area };
    try {
      const route = router.route(request);
      return route instanceof Promise ? route.then(answered).catch(failed) : answered(route);
    } catch (error) {
      return failed(error);
    }
  }

  /** Writes down what a router has answered. When the ends have moved meanwhile, the line follows them. */
  answered(id: string, { spec, route, obstacles, area }: Answer): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    const isCurrent = entry.spec === spec;
    const { ends } = entry.spec;
    const corners = cornersOf(lineThrough(spec.ends, route.points));
    this.write(id, entry, {
      id,
      ends,
      corners: isCurrent ? corners : followEnds(corners, spec.ends, ends),
      obstacles,
    });
    // A node close to the line leaves less space to shift it, and to build a bridge.
    const line = rectAround(lineThrough(ends, corners), this.reach);
    this.areas.update({ id, rect: getBoundsOfRects(line, route.area ?? area), value: null });
  }

  /** Lets the line of an edge follow its ends until its router has answered. */
  follow(id: string): void {
    const entry = this.entries.get(id);
    if (!entry?.line || isSame(entry.line.ends, entry.spec.ends)) return;
    const { line } = entry;
    const { ends } = entry.spec;
    const corners = followEnds(line.corners, line.ends, ends);
    this.write(id, entry, { ...line, ends, corners });
  }

  private write(id: string, entry: Entry, line: Line): void {
    entry.line = line;
    this.lanes.set(id, line);
  }

  /**
   * Puts the lines beside each other and adds the bridges, for the edges that have changed and the ones around them.
   *
   * @returns the edges with other points than before
   */
  settle(): string[] {
    for (const [id, corners] of this.lanes.settle()) {
      const entry = this.entries.get(id);
      if (!entry?.line) continue;
      const { line } = entry;
      const placed = lineThrough(line.ends, corners ?? line.corners);
      this.touched.add(id);
      if (entry.placed && samePoints(entry.placed, placed)) continue;
      entry.placed = placed;
      this.crossings.set(id, placed, this.touched);
    }
    const redraw = [...this.touched];
    this.touched.clear();
    return redraw.filter((id) => {
      const entry = this.entries.get(id);
      const points = entry?.line && entry.placed && this.draw(entry.line, entry.placed);
      if (!entry || !points || (entry.points && samePoints(entry.points, points))) return false;
      entry.points = points;
      return true;
    });
  }

  private draw(line: Line, placed: readonly Point[]): readonly RoutePoint[] {
    const { bridge } = this.options;
    if (bridge <= 0) return placed.slice(1, -1);
    return withBridges(placed, (from, to) => this.crossings.across(line.id, from, to), bridge, line.obstacles);
  }
}
