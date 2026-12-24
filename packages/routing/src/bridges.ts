import { GridIndex, type XYPosition } from '@wireloom/kernel';
import type { RouteObstacle } from './edge-router';
import { rectAround, samePoint, type Point } from './shapes';

/** A point of a routed edge. */
export interface RoutePoint extends XYPosition {
  /**
   * With this the line does not turn here: it goes over another edge on a bridge of this radius. A router needs not
   * set it, the flow adds the bridges.
   */
  bridge?: number;
}

/** How close to its own ends a line is crossed without a bridge: there two edges meet rather than cross. */
const MARGIN = 1;
/** How far a segment reaches to each side in the index, which is not made for things without a breadth. */
const BREADTH = 60;

/** A horizontal or vertical part of a line, from the smaller coordinates to the larger ones. */
interface Segment {
  readonly owner: string;
  readonly from: Point;
  readonly to: Point;
}

/** Finds the segments that cross each other. */
export class Crossings {
  /** The horizontal and the vertical segments by place. */
  private readonly flat = new GridIndex<Segment>();
  private readonly upright = new GridIndex<Segment>();
  private readonly counts = new Map<string, number>();

  /**
   * Writes a line with its ends, or takes it out.
   *
   * @param id - the edge
   * @param line - its points
   * @param touched - gets the edges that cross it, or have crossed it before
   */
  set(id: string, line: readonly Point[], touched: Set<string>): void {
    const touch = ({ from, to }: Segment): void => {
      for (const { value } of this.flat.search(rectAround([from, to], 1), true)) touched.add(value.owner);
    };
    for (let index = this.counts.get(id) ?? 0; index > 0; index--) {
      const key = `${String(index)} ${id}`;
      const before = this.upright.get(key);
      if (before) touch(before.value);
      this.upright.remove(key);
      this.flat.remove(key);
    }
    this.counts.set(id, line.length);
    for (const [index, to] of line.entries()) {
      const from = line[index - 1];
      if (!from || samePoint(from, to)) continue;
      const isBackwards = to.x < from.x || to.y < from.y;
      const value = { owner: id, from: isBackwards ? to : from, to: isBackwards ? from : to };
      const entry = { id: `${String(index)} ${id}`, rect: rectAround([from, to], BREADTH), value };
      if (from.y === to.y) this.flat.update(entry);
      if (from.x !== to.x) continue;
      this.upright.update(entry);
      touch(value);
    }
  }

  /** Where the vertical segments of other lines cross a horizontal one, from left to right. */
  across(id: string, from: Point, to: Point): number[] {
    const left = Math.min(from.x, to.x) + MARGIN;
    const right = Math.max(from.x, to.x) - MARGIN;
    const crossed = this.upright
      .search(rectAround([from, to], 1), true)
      .flatMap(({ value: { owner, from: top, to: bottom } }) =>
        owner !== id && top.x > left && top.x < right && to.y > top.y + MARGIN && to.y < bottom.y - MARGIN
          ? [top.x]
          : [],
      );
    return [...new Set(crossed)].sort((a, b) => a - b);
  }
}

/**
 * The points of a line with a bridge wherever a horizontal stretch crosses the vertical stretch of another line.
 * So of two edges that cross it is always the horizontal one that has the bridge.
 *
 * @param line - the line with its ends
 * @param across - where other lines cross a horizontal segment, from left to right
 * @param radius - the radius of a bridge
 * @param nodes - the nodes near the line; where one is close above it a bridge is smaller
 * @returns the points without the ends
 */
export function withBridges(
  line: readonly Point[],
  across: (from: Point, to: Point) => number[],
  radius: number,
  nodes: readonly RouteObstacle[],
): RoutePoint[] {
  const radiusAt = (x: number, y: number): number =>
    nodes.reduce(
      (least, node) =>
        node.x < x + radius && node.x + node.width > x - radius && node.y < y
          ? Math.min(least, Math.max(0, y - node.y - node.height))
          : least,
      radius,
    );
  const points = line.flatMap((to, index): RoutePoint[] => {
    const from = line[index - 1];
    if (from?.y !== to.y) return [{ ...to }];
    const crossed = across(from, to);
    if (to.x < from.x) crossed.reverse();
    return [...crossed.map((x) => ({ x, y: to.y, bridge: radiusAt(x, to.y) })), { ...to }];
  });
  return points.slice(1, -1);
}
