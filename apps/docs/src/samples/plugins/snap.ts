import { Directive } from '@angular/core';
import { injectFlowRuntime, provideWireloom, withDragModifiers, type DragModifier } from '@wireloom/core';

const REACH = 6;

/** Puts a dragged node on the left side of a node above or below it. */
const snapLeft: DragModifier = (positions) => {
  const { nodes, spatial } = injectFlowRuntime();
  return new Map(
    [...positions].map(([id, position]) => {
      const { width = 0, height = 0 } = nodes.measured(id) ?? {};
      // Ask the spatial service for the neighbours; do not walk all nodes in every frame.
      const near = spatial.nodesIn({ x: position.x - REACH, y: position.y - 200, width, height: height + 400 }, true);
      const x = near
        .filter((other) => !positions.has(other))
        .map((other) => nodes.internalNode(other)?.internals.positionAbsolute.x)
        .find((left) => left !== undefined && Math.abs(left - position.x) <= REACH);
      return [id, x === undefined ? position : { ...position, x }];
    }),
  );
};

@Directive({
  selector: 'wire-loom[appSnapLeft], [wlFlow][appSnapLeft], wl-flow-provider[appSnapLeft]',
  // What a directive provides counts for the flow it is on.
  providers: [provideWireloom(withDragModifiers(snapLeft))],
})
export class SnapLeft {}
