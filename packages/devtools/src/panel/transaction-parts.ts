import type { CommittedTransaction, Transaction, TransactionChanges, TransactionMeta } from '@wireloom/primitives';

/** How many nodes and edges a transaction changes, each counted once. */
export interface Counts {
  readonly nodes: number;
  readonly edges: number;
}

const counted = new WeakMap<TransactionChanges, Counts>();

/** The numbers of a transaction. A transaction never changes, so it is counted once. */
export function countsOf(transaction: TransactionChanges): Counts {
  let counts = counted.get(transaction);
  if (!counts) {
    counts = {
      nodes: new Set(transaction.nodeChanges.map(({ id }) => id)).size,
      edges: new Set(transaction.edgeChanges.map(({ id }) => id)).size,
    };
    counted.set(transaction, counts);
  }
  return counts;
}

/** The frames of a live transaction and its commit have the same one. */
export const keyOf = ({ origin, label, gesture }: TransactionMeta): string => JSON.stringify([origin, label, gesture]);

/** Whether a transaction changes a node or an edge with this id. */
export const concerns = ({ nodeChanges, edgeChanges }: TransactionChanges, id: string): boolean =>
  nodeChanges.some((change) => change.id === id) || edgeChanges.some((change) => change.id === id);

/** The changes without the empty parts, and with an id only the ones of that node or edge. */
export function changesOf(changes: TransactionChanges, id: string): Partial<TransactionChanges> {
  const nodeChanges = id ? changes.nodeChanges.filter((change) => change.id === id) : changes.nodeChanges;
  const edgeChanges = id ? changes.edgeChanges.filter((change) => change.id === id) : changes.edgeChanges;
  return {
    ...(nodeChanges.length > 0 && { nodeChanges }),
    ...(edgeChanges.length > 0 && { edgeChanges }),
    ...(changes.nodeOrder && { nodeOrder: changes.nodeOrder }),
    ...(changes.edgeOrder && { edgeOrder: changes.edgeOrder }),
  };
}

export const inverseOf = (transaction: Transaction | CommittedTransaction): TransactionChanges | undefined =>
  'inverse' in transaction ? transaction.inverse : undefined;
