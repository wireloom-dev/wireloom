import type { EdgeEndpoints, Rect, XYPosition } from '@wireloom/kernel';

/** A node an edge goes around. */
export interface RouteObstacle extends Readonly<Rect> {
  /** The id of the node. */
  readonly id: string;
}

/**
 * One edge that needs a way: where it starts and ends, and what is in between. Plain data that survives
 * `structuredClone`, so that it can go to a worker.
 */
export interface RouteRequest extends Readonly<EdgeEndpoints> {
  /** The id of the edge. */
  readonly id: string;
  /** The id of the node it starts at. */
  readonly source: string;
  /** The id of the node it ends at. */
  readonly target: string;
  /**
   * The nodes that overlap `area`, the two at the ends included. A node with one of the ends inside of it, such as
   * the group they are in, is left out: it cannot be avoided.
   */
  readonly obstacles: readonly RouteObstacle[];
  /** The part of the flow the obstacles are known of. */
  readonly area: Readonly<Rect>;
}

/** The way of an edge. */
export interface EdgeRoute {
  /** Where the line turns, in flow coordinates and without its two ends. A straight line has none. */
  readonly points: readonly Readonly<XYPosition>[];
  /**
   * What the way depends on: the edge is routed again when a node comes, goes or moves in this rectangle. The
   * smaller it is, the less is computed during a drag.
   *
   * @default the area of the request
   */
  readonly area?: Readonly<Rect>;
}

/**
 * Finds ways for edges. `orthogonalRouter()` implements it, and a router of your own is used the same way.
 *
 * The answer may depend on the request and on nothing else. The flow keeps it, and undo relies on getting the same
 * way for the same places.
 *
 * @example
 * ```ts
 * const elbow: EdgeRouter = {
 *   route: ({ targetX, sourceY }) => ({ points: [{ x: targetX, y: sourceY }] }),
 * };
 * ```
 */
export interface EdgeRouter {
  /**
   * Finds the way of one edge.
   *
   * @param request - the edge and the nodes around it
   * @returns the way, at once or later; or `null` when there is none in the area. Then the flow asks again with
   *   a larger one, and in the end draws the edge as if nothing were in between
   */
  route(request: RouteRequest): EdgeRoute | null | Promise<EdgeRoute | null>;
  /**
   * Whether the answers come from a worker. Such a router is not asked on the server, where the edges are drawn as
   * if nothing were in between.
   *
   * @default false
   */
  readonly worker?: boolean;
  /**
   * Lets go of what the router keeps, such as a worker. Called when a flow that has used it is destroyed. The router
   * can be used again afterwards.
   */
  release?(): void;
}
