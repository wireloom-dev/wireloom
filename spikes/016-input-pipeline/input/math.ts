/** Pure geometry. WP-104 takes this from the kernel. */
import { handlesOf, type FlowNode, type HandleRef } from '../flow/model';
import type { Point } from './types';

const velocity = (value: number, min: number, max: number) => {
  if (value < min) return Math.min(Math.max(min - value, 1), min) / min;
  if (value > max) return -Math.min(Math.max(value - max, 1), min) / min;
  return 0;
};

/** Upstream `calcAutoPan`. */
export const autoPan = (at: Point, size: { width: number; height: number }, speed: number, edge = 40): Point => ({
  x: velocity(at.x, edge, size.width - edge) * speed,
  y: velocity(at.y, edge, size.height - edge) * speed,
});

/** Half the side of a handle box: what counts as being under the pointer. */
export const HANDLE_HIT = 4;

/**
 * The handle a connection snaps to, from geometry instead of `elementFromPoint`. As upstream:
 * a handle under the pointer wins (the topmost, so the last one), else the closest within the
 * radius, and of several at one distance the one of the opposite type.
 */
export function findHandle(
  nodes: readonly FlowNode[],
  at: Point,
  from: HandleRef,
  radius: number,
): { ref: HandleRef; at: Point } | null {
  const all = nodes
    .filter((n) => !n.hidden)
    .flatMap(handlesOf)
    .filter(({ ref }) => ref.nodeId !== from.nodeId || ref.type !== from.type || ref.handleId !== from.handleId);
  const under = [...all].reverse().find((h) => Math.abs(h.at.x - at.x) <= HANDLE_HIT && Math.abs(h.at.y - at.y) <= HANDLE_HIT);
  if (under) return under;
  const distance = (h: { at: Point }) => Math.hypot(h.at.x - at.x, h.at.y - at.y);
  const near = all.filter((h) => distance(h) <= radius);
  const best = Math.min(...near.map(distance));
  const closest = near.filter((h) => distance(h) === best);
  return closest.find((h) => h.ref.type !== from.type) ?? closest[0] ?? null;
}

export function inPolygon(point: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as Point;
    const b = polygon[j] as Point;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
