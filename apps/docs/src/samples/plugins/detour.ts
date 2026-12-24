import { DestroyRef, Directive, inject } from '@angular/core';
import { injectFlowRuntime, provideWireloom, withEdgePaths, type EdgePathFn } from '@wireloom/core';

/** Draws a line through the points of the edge. It depends on its parameters alone. */
const throughPoints: EdgePathFn = ({ sourceX, sourceY, targetX, targetY, points = [] }) => {
  const line = [{ x: sourceX, y: sourceY }, ...points, { x: targetX, y: targetY }];
  const label = line[Math.floor(line.length / 2)] ?? { x: sourceX, y: sourceY };
  return [`M${line.map(({ x, y }) => `${String(x)},${String(y)}`).join(' L')}`, label.x, label.y, 0, 0];
};

/** Leads the edges of the type `detour` around the right side of the node they start from, whenever it moves. */
@Directive({
  selector: 'wire-loom[appDetours], [wlFlow][appDetours], wl-flow-provider[appDetours]',
  providers: [provideWireloom(withEdgePaths({ detour: throughPoints }))],
})
export class Detours {
  constructor() {
    const { edges, nodes, transactions } = injectFlowRuntime();
    // The points are part of the step that moves the node, so an undo takes both back.
    const end = transactions.intercept((changes, next) => {
      const edgeChanges = changes.nodeChanges.flatMap((change) => {
        if (change.type !== 'position' || !change.position) return [];
        const { x, y } = change.position;
        const { width = 0, height = 0 } = nodes.measured(change.id) ?? {};
        const points = [
          { x: x + width / 2, y: y + height + 20 },
          { x: x + width + 20, y: y + height + 20 },
          { x: x + width + 20, y: y - 20 },
        ];
        return edges
          .list()
          .filter((edge) => edge.type === 'detour' && edge.source === change.id)
          .map(({ id }) => ({ id, type: 'update' as const, item: { pathOptions: { points } } }));
      });
      next({ ...changes, edgeChanges: [...changes.edgeChanges, ...edgeChanges] });
    });
    inject(DestroyRef).onDestroy(end);
  }
}
