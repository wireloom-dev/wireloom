/* What a rectangle query means. Every index asks this function, so they cannot differ. */
import { getOverlappingArea } from '../geometry/index.js';
import type { Rect } from '../model/index.js';
import type { SpatialEntry } from './spatial.js';

/**
 * The test of upstream's `getNodesInside` (xyflow packages/system/src/utils/graph.ts at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0).
 */
export function isInside(entry: SpatialEntry<unknown>, rect: Readonly<Rect>, partially: boolean): boolean {
  if (entry.always) return true;
  const overlap = getOverlappingArea(rect, entry.rect);
  return (partially && overlap > 0) || overlap >= entry.rect.width * entry.rect.height;
}
