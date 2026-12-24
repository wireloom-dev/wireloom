import { computed, type Signal } from '@angular/core';
import { edgePaths, type EdgePathResult } from '@wireloom/kernel';
import type { BuiltInEdge } from './built-in-edge';

/**
 * The path and the place of the label of a built-in edge.
 *
 * @param edge - the inputs
 * @param type - the built-in path function
 */
export function drawEdge(edge: BuiltInEdge, type: keyof typeof edgePaths): Signal<EdgePathResult> {
  return computed(() =>
    edgePaths[type]({
      ...edge.pathOptions(),
      sourceX: edge.sourceX(),
      sourceY: edge.sourceY(),
      targetX: edge.targetX(),
      targetY: edge.targetY(),
      sourcePosition: edge.sourcePosition(),
      targetPosition: edge.targetPosition(),
    }),
  );
}
