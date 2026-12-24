import type { Edge } from '@wireloom/kernel';

/** Whether two edges connect the same handles. Without an id the first handle is meant, as with `null`. */
export const sameEnds = (a: Edge, b: Edge): boolean =>
  a === b ||
  (a.source === b.source &&
    a.target === b.target &&
    (a.sourceHandle ?? null) === (b.sourceHandle ?? null) &&
    (a.targetHandle ?? null) === (b.targetHandle ?? null));
