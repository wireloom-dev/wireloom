import {
  invert,
  type Edge,
  type Node,
  type TransactionChanges,
  type TransactionMeta,
  type TransactionOrigin,
} from '@wireloom/kernel';

/** Changes with both lists, whatever the caller gave. */
export function complete({
  nodeChanges = [],
  edgeChanges = [],
  ...order
}: Partial<TransactionChanges>): TransactionChanges {
  return { nodeChanges, edgeChanges, ...order };
}

/** Whether there is neither a change nor an order. */
export function isEmpty({ nodeChanges, edgeChanges, nodeOrder, edgeOrder }: TransactionChanges): boolean {
  return nodeChanges.length === 0 && edgeChanges.length === 0 && !nodeOrder && !edgeOrder;
}

/** Whether changes touch the nodes at all. */
export const concernsNodes = ({ nodeChanges, nodeOrder }: TransactionChanges): boolean =>
  nodeChanges.length > 0 || nodeOrder !== undefined;

/** Whether changes touch the edges at all. */
export const concernsEdges = ({ edgeChanges, edgeOrder }: TransactionChanges): boolean =>
  edgeChanges.length > 0 || edgeOrder !== undefined;

/** The meta of a transaction that is complete. Whether it is live is nobody's choice but `begin`'s. */
export function metaOf(meta: Partial<TransactionMeta>, origin: TransactionOrigin): TransactionMeta {
  const complete: { -readonly [Key in keyof TransactionMeta]: TransactionMeta[Key] } = { origin, ...meta };
  delete complete.live;
  return complete;
}

/** Tells whether an element is there. */
export type Presence = (id: string) => boolean;

function fittingList<Change extends { readonly id: string; readonly type: string }>(
  changes: readonly Change[],
  exists: Presence,
): Change[] {
  const added = new Set(changes.flatMap(({ id, type }) => (type === 'add' && !exists(id) ? [id] : [])));
  return changes.filter(({ id, type }) => added.has(id) || (type !== 'add' && exists(id)));
}

/**
 * Leaves out what the state would ignore: an `add` of an element that is there, and any other change
 * of one that is not. What is left can be merged with other steps and has an inverse.
 */
export function fitting(changes: TransactionChanges, hasNode: Presence, hasEdge: Presence): TransactionChanges {
  return {
    ...changes,
    nodeChanges: fittingList(changes.nodeChanges, hasNode),
    edgeChanges: fittingList(changes.edgeChanges, hasEdge),
  };
}

/** The changes that undo `changes`, given the elements from before. An empty list when nothing would be different. */
export function inverseOf(
  changes: TransactionChanges,
  nodesBefore: readonly Node[],
  edgesBefore: readonly Edge[],
): TransactionChanges {
  return {
    nodeChanges: invert(changes.nodeChanges, nodesBefore),
    edgeChanges: invert(changes.edgeChanges, edgesBefore),
    ...(changes.nodeOrder && { nodeOrder: nodesBefore.map(({ id }) => id) }),
    ...(changes.edgeOrder && { edgeOrder: edgesBefore.map(({ id }) => id) }),
  };
}
