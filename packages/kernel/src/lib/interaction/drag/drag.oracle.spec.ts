/*
 * The rules of a drag against upstream, all of them exact.
 *
 * `getDragItemExtent` has no comparison here: the installed @xyflow/system 1.0.1 is older than the pinned
 * commit and does not have it. drag.spec.ts holds it to the rules the pinned source states, and replays
 * traces recorded from the XYDrag of 1.0.1, which does the same arithmetic inside a closure.
 */
import { arbitraries, differential, drag, geometry, graph } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import type { InternalNode, XYPosition } from '../../model/index.js';
import { calculateSnapOffset, getDragItems, getEventNodes, isNotEmpty, type DraggedNode } from './drag-items.js';
import { moveNodes } from './index.js';

const options = { runs: 500 };
type Lookup = Parameters<typeof drag.getDragItems>[0];
type UpstreamNodes = Parameters<typeof graph.adoptUserNodes>[0];

/** The internal nodes of upstream, which both sides read. */
function adopt(nodes: UpstreamNodes, nodeOrigin: [number, number] = [0, 0]): Lookup {
  const lookup: Lookup = new Map();
  const parents: Parameters<typeof graph.adoptUserNodes>[2] = new Map();
  graph.adoptUserNodes(nodes, lookup, parents, { nodeOrigin });
  graph.updateAbsolutePositions(lookup, parents, { nodeOrigin });
  return lookup;
}
// The two packages declare the same shapes; upstream's name its enum types.
const asOurs = (lookup: Lookup): ReadonlyMap<string, InternalNode> =>
  lookup as ReadonlyMap<string, unknown> as ReadonlyMap<string, InternalNode>;

const pressed = fc.option(fc.integer({ min: 0, max: 7 }).map((index) => `n${String(index)}`));

describe('drag against upstream', () => {
  differential(
    'drag.getDragItems',
    fc.record({
      nodes: arbitraries.hierarchy(),
      nodesDraggable: fc.boolean(),
      pointer: arbitraries.position(),
      nodeId: pressed,
      onlyPressed: fc.boolean(),
    }),
    ({ nodes, nodesDraggable, pointer, nodeId, onlyPressed }) =>
      getDragItems(asOurs(adopt(nodes)), nodesDraggable, pointer, nodeId, onlyPressed).map((item) => ({
        id: item.id,
        position: item.position,
        distance: item.distance,
        positionAbsolute: item.positionAbsolute,
        extent: item.extent ?? null,
        measured: item.measured,
      })),
    ({ nodes, nodesDraggable, pointer, nodeId, onlyPressed }) =>
      [...drag.getDragItems(adopt(nodes), nodesDraggable, pointer, nodeId ?? undefined, onlyPressed).values()].map(
        (item) => ({
          id: item.id,
          position: item.position,
          distance: item.distance,
          positionAbsolute: item.internals.positionAbsolute,
          extent: item.extent ?? null,
          measured: item.measured,
        }),
      ),
    options,
  );

  differential(
    'drag.calculateSnapOffset',
    fc.record({
      nodes: arbitraries.nodes({ minLength: 1 }),
      pointer: arbitraries.position(),
      at: arbitraries.position(),
      snapGrid: arbitraries.snapGrid(),
    }),
    ({ nodes, pointer, at, snapGrid }) => {
      const [first] = getDragItems(asOurs(adopt(nodes)), true, pointer, 'n0', false);
      return first ? calculateSnapOffset({ x: at.x - first.distance.x, y: at.y - first.distance.y }, snapGrid) : null;
    },
    ({ nodes, pointer, at, snapGrid }) =>
      drag.calculateSnapOffset({ dragItems: drag.getDragItems(adopt(nodes), true, pointer, 'n0'), snapGrid, ...at }),
    options,
  );

  differential(
    'drag.getEventNodes',
    fc.record({
      nodes: arbitraries.hierarchy({ minLength: 1 }),
      nodeId: fc.option(fc.constant('n0')),
      dragging: fc.boolean(),
    }),
    ({ nodes, nodeId, dragging }) => {
      const lookup = asOurs(adopt(nodes));
      const dragged = getDragItems(lookup, true, { x: 0, y: 0 }, nodeId, false).flatMap((item): DraggedNode[] => {
        const node = lookup.get(item.id);
        return node ? [{ item, node }] : [];
      });
      if (!isNotEmpty(dragged)) return null;
      const { node, nodes: all } = getEventNodes(dragged, lookup.get(nodeId ?? ''), dragging);
      return [node, all];
    },
    ({ nodes, nodeId, dragging }) => {
      const nodeLookup = adopt(nodes);
      const dragItems = drag.getDragItems(nodeLookup, true, { x: 0, y: 0 }, nodeId ?? undefined);
      if (dragItems.size === 0) return null;
      return drag.getEventHandlerParams({ ...(nodeId && { nodeId }), dragItems, nodeLookup, dragging });
    },
    options,
  );

  // What useMoveSelectedNodes of the React package does to one node. Several nodes follow the rules of a
  // drag instead, see `moveNodes` in drag.spec.ts. A parent extent that cannot be applied differs between
  // 1.0.1 and the pin, so there is none here.
  differential(
    'drag.moveNodes',
    fc.record({
      nodes: arbitraries.nodes({ minLength: 1, maxLength: 3, sizes: 'always' }),
      delta: arbitraries.position(),
      snapToGrid: fc.boolean(),
      snapGrid: arbitraries.snapGrid(),
      nodeExtent: arbitraries.extent(),
      nodeOrigin: arbitraries.nodeOrigin(),
    }),
    ({ nodes, delta, nodeOrigin, ...rest }) => {
      const lookup = asOurs(adopt(nodes, nodeOrigin));
      const [change] = moveNodes(['n0'], delta, {
        geometry: { nodes: lookup, children: () => [] },
        options: { ...rest, nodeOrigin, nodesDraggable: true },
        viewport: { x: 0, y: 0, zoom: 1 },
      });
      return change?.type === 'position' ? change.position : (lookup.get('n0')?.position ?? null);
    },
    ({ nodes, delta, snapToGrid, snapGrid, nodeExtent, nodeOrigin }) => {
      const nodeLookup = adopt(nodes, nodeOrigin);
      const node = nodeLookup.get('n0');
      if (!node) throw new Error('the list is not empty');
      if (node.draggable === false) return node.position;
      const { x, y } = node.internals.positionAbsolute;
      const next: XYPosition = { x: x + delta.x, y: y + delta.y };
      return drag.calculateNodePosition({
        nodeId: 'n0',
        nextPosition: snapToGrid ? geometry.snapPosition(next, snapGrid) : next,
        nodeLookup,
        nodeExtent,
        nodeOrigin,
      }).position;
    },
    options,
  );
});
