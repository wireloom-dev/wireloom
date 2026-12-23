/*
 * Ported from xyflow packages/system/src/utils/store.ts (`handleExpandParent`) at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { getBoundsOfRects, getNodeDimensions, nodeToRect } from '../geometry/index.js';
import {
  defaults,
  type DimensionChange,
  type InternalNode,
  type NodeBase,
  type NodeOrigin,
  type PositionChange,
  type Rect,
} from '../model/index.js';

/** A child that may reach past its parent, with its rectangle in absolute coordinates. */
export type ExpandParentChild = Readonly<{ id: string; parentId: string; rect: Readonly<Rect> }>;

/**
 * The changes that grow parents around their children. A parent that grows to the left or to the top
 * moves, and its other children get the opposite change, so they stay where they are on screen.
 *
 * @param children - the children that moved or were resized; one with an unknown parent is ignored
 * @param lookup - all nodes by id
 * @param nodeOrigin - the origin of a parent that has none of its own, `[0, 0]` by default
 */
export function expandParents(
  children: readonly ExpandParentChild[],
  lookup: ReadonlyMap<string, InternalNode<NodeBase>>,
  nodeOrigin: Readonly<NodeOrigin> = defaults.nodeOrigin,
): (PositionChange | DimensionChange)[] {
  const expansions = new Map<string, { parent: InternalNode<NodeBase>; rect: Rect }>();
  for (const child of children) {
    const parent = lookup.get(child.parentId);
    if (!parent) continue;
    const rect = expansions.get(child.parentId)?.rect ?? nodeToRect(parent);
    expansions.set(child.parentId, { parent, rect: getBoundsOfRects(rect, child.rect) });
  }

  const changes: (PositionChange | DimensionChange)[] = [];
  const moved = new Set(children.map((child) => child.id));
  for (const [parentId, { parent, rect }] of expansions) {
    const { positionAbsolute } = parent.internals;
    const { width, height } = getNodeDimensions(parent);
    const origin = parent.origin ?? nodeOrigin;
    const left = Math.round(Math.max(0, positionAbsolute.x - rect.x));
    const top = Math.round(Math.max(0, positionAbsolute.y - rect.y));
    const newWidth = Math.max(width, Math.round(rect.width));
    const newHeight = Math.max(height, Math.round(rect.height));
    // With an origin other than the top left corner, a larger size alone moves that corner.
    const originX = (newWidth - width) * origin[0];
    const originY = (newHeight - height) * origin[1];

    if (left > 0 || top > 0 || originX || originY) {
      const position = { x: parent.position.x - left + originX, y: parent.position.y - top + originY };
      changes.push({ id: parentId, type: 'position', position });
      for (const sibling of lookup.values()) {
        if (sibling.parentId !== parentId || moved.has(sibling.id)) continue;
        const { x, y } = sibling.position;
        changes.push({ id: sibling.id, type: 'position', position: { x: x + left, y: y + top } });
      }
    }
    if (width < rect.width || height < rect.height || left || top) {
      changes.push({
        id: parentId,
        type: 'dimensions',
        setAttributes: true,
        dimensions: {
          width: newWidth + (left ? origin[0] * left - originX : 0),
          height: newHeight + (top ? origin[1] * top - originY : 0),
        },
      });
    }
  }
  return changes;
}
