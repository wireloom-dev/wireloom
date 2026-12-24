import type { Edge } from '@wireloom/core';
import { carryPoints, type EdgeEnds } from '@wireloom/plugins/editable-edges';

/** Gives an edge other ends in an array of your own, and takes its control points along. */
export function withEnds(edge: Edge, before: EdgeEnds, after: EdgeEnds): Edge {
  const points = carryPoints(edge.pathOptions?.points ?? [], before, after);
  return { ...edge, pathOptions: { ...edge.pathOptions, points } };
}
