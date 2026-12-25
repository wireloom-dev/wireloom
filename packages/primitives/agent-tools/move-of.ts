import { Injector, inject, runInInjectionContext } from '@angular/core';
import { calculateNodePosition, moveNodes, type NodeChange, type XYPosition } from '@wireloom/kernel';
import { DRAG_MODIFIERS, injectExtensions, injectFlowRuntime } from '@wireloom/primitives';

/**
 * What an agent moves, by the rules for a person who drags a node: as far as the flags, the grid, the modifiers of a
 * drag and the extents allow.
 *
 * Call it in the injection context of the flow.
 *
 * @internal
 * @returns the changes that bring a node to a position, none when it cannot come any nearer. `undefined` for a node
 *   that must not be moved
 */
export function injectMoveOf(): (id: string, position: XYPosition) => readonly NodeChange[] | undefined {
  const injector = inject(Injector);
  const { nodes, options, viewport } = injectFlowRuntime();
  const modifiers = injectExtensions(DRAG_MODIFIERS);
  return (id, position) => {
    const lookup = nodes.lookup();
    const node = lookup.get(id);
    const nodesDraggable = options.get('nodesDraggable')();
    if (!node || !(node.draggable ?? nodesDraggable)) return undefined;
    const [nodeOrigin, nodeExtent] = [options.get('nodeOrigin')(), options.get('nodeExtent')()];
    // Where it is shown, which is not its `position` when that is outside of its extent.
    const { position: from } = calculateNodePosition({
      nodeId: id,
      nextPosition: node.internals.positionAbsolute,
      nodeLookup: lookup,
      nodeOrigin,
      nodeExtent,
    });
    const context = {
      viewport: viewport.viewport(),
      geometry: { nodes: lookup, children: (parentId: string) => nodes.children(parentId) },
      options: {
        nodesDraggable,
        nodeOrigin,
        nodeExtent,
        snapToGrid: options.get('snapToGrid')(),
        snapGrid: options.get('snapGrid')(),
        modifiers,
      },
    };
    // A modifier may inject something.
    return runInInjectionContext(injector, () =>
      moveNodes([id], { x: position.x - from.x, y: position.y - from.y }, context),
    );
  };
}
