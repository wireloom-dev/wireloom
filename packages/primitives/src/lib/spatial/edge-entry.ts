import {
  boxToRect,
  edgePaths,
  getBoundsOfBoxes,
  getBoundsOfRects,
  getNearestPointOnPath,
  getPathCurves,
  type EdgePathFn,
  type Rect,
  type SpatialEntry,
  type XYPosition,
} from '@wireloom/kernel';
import type { EdgesState, NodesState } from '../contracts';
import type { EdgePathMap } from '../types';

/** Where an edge is. */
export interface EdgePlace {
  /**
   * The box around the two nodes, which decides whether the edge is in view. As in `isEdgeVisible` it is at
   * least 1 wide and high.
   */
  readonly box: Readonly<Rect>;
  /** Whether the line is known as well. The rectangle of the entry is then around both. */
  readonly hasPath: boolean;
}

/** Asks the kernel about a path. A path function of the application may write what the kernel cannot read. */
function measure<T>(path: string | undefined, read: (path: string) => T): T | undefined {
  if (path === undefined) return undefined;
  try {
    return read(path);
  } catch {
    return undefined;
  }
}

/**
 * A rectangle around a box and the control points of a path. It can be larger than the one around the line,
 * but never smaller. That will do for an index, because who looks for a line measures the distance itself.
 */
const withControlPoints = (box: Rect, path: string): Rect =>
  getPathCurves(path).reduce((rect, value, index) => {
    // The numbers are x and y in turns. Each one makes the rectangle larger in its own direction.
    const { x, y } = index % 2 === 0 ? { x: value, y: rect.y } : { x: rect.x, y: value };
    return getBoundsOfRects(rect, { x, y, width: 0, height: 0 });
  }, box);

/** Finds out where edges are. */
export class EdgePlaces {
  /**
   * @param nodes - the nodes
   * @param edges - the edges
   * @param paths - the path functions by type
   */
  constructor(
    private readonly nodes: NodesState,
    private readonly edges: EdgesState,
    private readonly paths: EdgePathMap,
  ) {}

  /**
   * The entry of an edge; nothing while one of its nodes does not exist.
   *
   * @param id - the edge
   * @param withPath - whether the line has to be found as well, which costs much more than the box
   */
  entry(id: string, withPath: boolean): SpatialEntry<EdgePlace> | undefined {
    const edge = this.edges.edge(id);
    const source = edge && this.nodes.geometry(edge.source);
    const target = edge && this.nodes.geometry(edge.target);
    if (!source || !target) return undefined;
    const { x, y, width, height } = boxToRect(getBoundsOfBoxes(source.bounds, target.bounds));
    const box = { x, y, width: width || 1, height: height || 1 };
    const around = withPath ? measure(this.path(id), (path) => withControlPoints(box, path)) : undefined;
    return { id, rect: around ?? box, value: { box, hasPath: around !== undefined } };
  }

  /**
   * How far a point is from the line of an edge, `Infinity` when there is none.
   *
   * @param id - the edge
   * @param point - the point in flow coordinates
   */
  distance(id: string, point: Readonly<XYPosition>): number {
    const nearest = measure(this.path(id), (path) => getNearestPointOnPath(path, point));
    return nearest ? Math.hypot(nearest.x - point.x, nearest.y - point.y) : Infinity;
  }

  /** The line of an edge. An unknown type is drawn like the default one, as upstream. */
  private path(id: string): string | undefined {
    const edge = this.edges.edge(id);
    const endpoints = this.edges.endpoints(id);
    if (!edge || !endpoints) return undefined;
    const { type = 'default', pathOptions } = edge;
    const own: EdgePathFn | undefined = Object.hasOwn(this.paths, type) ? this.paths[type] : undefined;
    return (own ?? edgePaths.default)({ ...endpoints, ...pathOptions })[0];
  }
}
