import { getOverlappingArea, type Rect } from '@wireloom/kernel';
import type { FlowRuntime } from '@wireloom/primitives';

/**
 * The nodes a box may be in line with: above and below it, and beside it, up to a distance. A node that is
 * anywhere else has no edge near one of the box, so nobody asks for it.
 *
 * @param runtime - the flow
 * @param box - the box
 * @param tolerance - how far the box may go, in flow units
 * @param reach - how far away a node may be, in flow units
 * @param isOut - leaves out nodes that move with the box
 */
export function neighboursOf(
  { nodes, spatial }: Pick<FlowRuntime, 'nodes' | 'spatial'>,
  { x, y, width, height }: Readonly<Rect>,
  tolerance: number,
  reach: number,
  isOut: (id: string) => boolean,
): Rect[] {
  // One more, because a search leaves out what only touches its area.
  const side = tolerance + 1;
  const areas: Rect[] = [
    { x: x - side, y: y - reach, width: width + 2 * side, height: height + 2 * reach },
    { x: x - reach, y: y - side, width: width + 2 * reach, height: height + 2 * side },
  ];
  const found = new Map<string, Rect>();
  for (const area of areas) {
    for (const id of spatial.nodesIn(area, true)) {
      if (found.has(id)) continue;
      const geometry = nodes.geometry(id);
      if (!geometry) continue;
      const rect = { ...geometry.positionAbsolute, ...geometry.dimensions };
      // Every answer has the nodes without a size and the ones that are dragged, wherever they are.
      if (getOverlappingArea(area, rect) > 0 && !isOut(id)) found.set(id, rect);
    }
  }
  return [...found.values()];
}
