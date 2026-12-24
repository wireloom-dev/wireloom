import { computed, type Signal } from '@angular/core';
import { boxToRect, getBoundsOfBoxes, type Box, type Rect } from '@wireloom/kernel';
import type { NodesState } from '@wireloom/primitives';

/** For ten thousand nodes this makes as many groups as each has nodes, so a move reads twice a hundred values. */
const GROUP = 100;

const isSame = (a: Box | null, b: Box | null): boolean =>
  a && b ? a.x === b.x && a.y === b.y && a.x2 === b.x2 && a.y2 === b.y2 : a === b;

function union(boxes: Iterable<Box | null>): Box | null {
  let bounds: Box | null = null;
  for (const box of boxes) if (box) bounds = bounds ? getBoundsOfBoxes(bounds, box) : box;
  return bounds;
}

/**
 * The rectangle around the nodes that are not hidden, `null` when there is none. A node that moves reads the
 * nodes of its group again and not all of them.
 *
 * @param nodes - the nodes
 */
export function nodesBounds(nodes: NodesState): Signal<Rect | null> {
  const boxOf = (id: string): Box | null => (nodes.node(id)?.hidden ? null : (nodes.geometry(id)?.bounds ?? null));
  const groups = computed(() => {
    const ids = nodes.ids();
    return Array.from({ length: Math.ceil(ids.length / GROUP) }, (_, index) => {
      const group = ids.slice(index * GROUP, (index + 1) * GROUP);
      return computed(() => union(group.map(boxOf)), { equal: isSame });
    });
  });
  const bounds = computed(() => union(groups().map((group) => group())), { equal: isSame });
  return computed(() => {
    const box = bounds();
    return box && boxToRect(box);
  });
}
