import { getHandlePosition, getUnionOfRects, type HandleBounds, type SpatialEntry } from '@wireloom/kernel';
import type { NodesState } from '../contracts';

/**
 * The entry of the handles of a node: the rectangle around them, and each handle with its centre in flow
 * coordinates as `x` and `y`, as `getClosestHandle` of the kernel returns it.
 *
 * @param nodes - the nodes
 * @param id - the node
 * @returns nothing for a node that is hidden or has no handles
 */
export function handleEntry(nodes: NodesState, id: string): SpatialEntry<readonly HandleBounds[]> | undefined {
  const geometry = nodes.geometry(id);
  const bounds = nodes.handles(id);
  if (!geometry || !bounds || nodes.node(id)?.hidden) return undefined;
  const { x, y } = geometry.positionAbsolute;
  const handles = [...(bounds.source ?? []), ...(bounds.target ?? [])];
  const rect = getUnionOfRects(handles.map((handle) => ({ ...handle, x: x + handle.x, y: y + handle.y })));
  if (!rect) return undefined;
  const value = handles.map((handle) => ({ ...handle, ...getHandlePosition(geometry, handle, undefined, true) }));
  return { id, rect, value };
}
