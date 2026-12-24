/* Transactions: groups of changes with their meta, as plain data. Upstream has no counterpart. */
import type {
  CommittedTransaction,
  Edge,
  EdgeChange,
  Node,
  Transaction,
  TransactionChanges,
  TransactionMeta,
} from '../model/index.js';
import {
  changeElement,
  groupChanges,
  isRemoval,
  pushChanges,
  writeChanges,
  type AnyChange,
  type ChangeGroups,
  type ElementChange,
} from './apply.js';
import { collectWrites, writesToChanges } from './fields.js';

/** Works on a list of changes without knowing whether they are of nodes or of edges. */
type ListOperation = <T extends { id: string }>(lists: readonly Iterable<AnyChange<T>>[]) => AnyChange<T>[];

/**
 * A transaction from its meta and its changes. The lists are copied; the elements in them are not.
 *
 * @param meta - Who asked for it, its label, its gesture and whether it is live.
 * @param changes - The changes of nodes, of edges, or both.
 * @example
 * ```ts
 * createTransaction({ origin: 'user', label: 'Delete' }, { nodeChanges: [removeChange('a')] });
 * ```
 */
export function createTransaction<N extends Node = Node, E extends Edge = Edge>(
  meta: TransactionMeta,
  { nodeChanges = [], edgeChanges = [], nodeOrder, edgeOrder }: Partial<TransactionChanges<N, E>>,
): Transaction<N, E> {
  return {
    meta: { ...meta },
    nodeChanges: [...nodeChanges],
    edgeChanges: [...edgeChanges],
    ...(nodeOrder && { nodeOrder: [...nodeOrder] }),
    ...(edgeOrder && { edgeOrder: [...edgeOrder] }),
  };
}

/**
 * One transaction that does what the given ones do one after another. Each must fit the state the one
 * before it left: it adds only elements that are not there and changes only elements that are.
 *
 * The meta is that of the first transaction; the result is live when the last one is. When all of them
 * are committed, so is the result, and its inverse undoes them all.
 *
 * Every element ends with the same value. Its place in the array can differ in two cases, because a
 * list of changes cannot say it: an element that is removed and added again keeps its old place, and
 * an index is not corrected for an element that a later transaction removes. Whoever has the state
 * before the first transaction gets an exact inverse from `invert`. Of the orders the transactions carry
 * the last one counts.
 *
 * @param transactions - At least one, in the order they were applied.
 */
export function mergeTransactions<N extends Node = Node, E extends Edge = Edge>(
  transactions: readonly [CommittedTransaction<N, E>, ...CommittedTransaction<N, E>[]],
): CommittedTransaction<N, E>;
/** One transaction that does what the given ones do one after another. */
export function mergeTransactions<N extends Node = Node, E extends Edge = Edge>(
  transactions: readonly [Transaction<N, E>, ...Transaction<N, E>[]],
): Transaction<N, E>;
export function mergeTransactions<N extends Node, E extends Edge>(
  transactions: readonly [Transaction<N, E>, ...Transaction<N, E>[]],
): Transaction<N, E> {
  const live = transactions.at(-1)?.meta.live === true;
  const merged = { meta: { ...transactions[0].meta, live }, ...mapChanges(transactions, mergeLists) };
  const inverses = transactions.flatMap((transaction) => (isCommitted(transaction) ? [transaction.inverse] : []));
  if (inverses.length < transactions.length) return merged;
  return { ...merged, inverse: mapChanges(inverses.reverse(), mergeLists) } as Transaction<N, E>;
}

/**
 * The same transaction with one change per element and field: the last value of every field, and in
 * the inverse of a committed transaction the first one. An added element carries its later changes
 * in itself, a removed one keeps only its removal.
 *
 * Together with {@link mergeTransactions} it turns the frames of a drag into one step.
 *
 * @param transaction - The merged frames of a live transaction, or any other transaction.
 * @example
 * ```ts
 * const step = coalesce(mergeTransactions(frames));
 * ```
 */
export function coalesce<N extends Node = Node, E extends Edge = Edge>(
  transaction: CommittedTransaction<N, E>,
): CommittedTransaction<N, E>;
/** The same transaction with one change per element and field. */
export function coalesce<N extends Node = Node, E extends Edge = Edge>(
  transaction: Transaction<N, E>,
): Transaction<N, E>;
export function coalesce<N extends Node, E extends Edge>(transaction: Transaction<N, E>): Transaction<N, E> {
  const collapsed = { meta: transaction.meta, ...mapChanges([transaction], coalesceLists) };
  if (!isCommitted(transaction)) return collapsed;
  return { ...collapsed, inverse: mapChanges([transaction.inverse], coalesceLists) } as Transaction<N, E>;
}

function isCommitted<N extends Node, E extends Edge>(
  transaction: Transaction<N, E>,
): transaction is CommittedTransaction<N, E> {
  return 'inverse' in transaction;
}

function mapChanges<N extends Node, E extends Edge>(
  parts: readonly TransactionChanges<N, E>[],
  operation: ListOperation,
): TransactionChanges<N, E> {
  const nodeOrder = parts.flatMap((part) => (part.nodeOrder ? [part.nodeOrder] : [])).at(-1);
  const edgeOrder = parts.flatMap((part) => (part.edgeOrder ? [part.edgeOrder] : [])).at(-1);
  return {
    ...(nodeOrder && { nodeOrder }),
    ...(edgeOrder && { edgeOrder }),
    nodeChanges: operation(parts.map((part) => part.nodeChanges as readonly AnyChange<N>[])),
    edgeChanges: operation(parts.map((part) => part.edgeChanges as readonly AnyChange<E>[])) as EdgeChange<E>[],
  };
}

function toList<T>({ adds, changes }: ChangeGroups<T>): AnyChange<T>[] {
  return [...adds.values(), ...[...changes.values()].flat()];
}

/** One list for several that apply in turn. Inside one list the order of an add and a remove has no meaning. */
const mergeLists: ListOperation = <T extends { id: string }>(lists: readonly Iterable<AnyChange<T>>[]) => {
  const merged = groupChanges<T>([]);
  for (const list of lists) {
    const { adds, changes } = groupChanges(list);
    for (const [id, own] of changes) {
      if (adds.has(id)) continue;
      const removal = own.find(isRemoval);
      if (!removal) pushChanges(merged, id, own);
      // Added on the way: it was never there.
      else if (merged.adds.delete(id)) merged.changes.delete(id);
      else merged.changes.set(id, [removal]);
    }
    for (const [id, add] of adds) {
      const own = changes.get(id) ?? [];
      if (own.some(isRemoval)) continue;
      if (merged.changes.get(id)?.some(isRemoval)) {
        merged.changes.set(id, [{ id, type: 'replace', item: add.item }, ...own]);
        continue;
      }
      if (!merged.adds.has(id)) merged.adds.set(id, add);
      if (own.length > 0) pushChanges(merged, id, own);
    }
  }
  return toList(merged);
};

const coalesceLists: ListOperation = <T extends { id: string }>(lists: readonly Iterable<AnyChange<T>>[]) => {
  const groups = groupChanges(lists.flatMap((list) => [...list]));
  for (const [id, own] of groups.changes) {
    const add = groups.adds.get(id);
    const item = add && changeElement(add.item, own);
    if (add && item) {
      groups.adds.set(id, { ...add, item });
      groups.changes.delete(id);
    } else {
      groups.adds.delete(id);
      groups.changes.set(id, coalesceElement(id, own));
    }
  }
  return toList(groups);
};

function coalesceElement<T extends { id: string }>(
  id: string,
  changes: readonly ElementChange<T>[],
): ElementChange<T>[] {
  const removal = changes.find(isRemoval);
  if (removal) return [removal];
  const last = changes.map(({ type }) => type).lastIndexOf('replace');
  const replace = changes[last];
  if (replace?.type !== 'replace') return writesToChanges(id, collectWrites(changes));
  return [{ ...replace, item: writeChanges(replace.item, changes.slice(last + 1)) }];
}
