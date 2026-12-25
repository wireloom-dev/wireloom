import {
  applyEdgeChanges,
  dataChange,
  orderElements,
  selectionChange,
  type Edge,
  type EdgeChange,
  type TransactionChanges,
} from '@wireloom/kernel';
import { differingFields } from '../../utils/differing-fields';
import { listChanges } from '../../utils/list-changes';

type Fields = Readonly<Record<string, unknown>>;

/** The edges after changes, in the order that came with them. */
export function applied(
  edges: readonly Edge[],
  changes: readonly EdgeChange[],
  order?: readonly string[],
): readonly Edge[] {
  const after = changes.length > 0 ? applyEdgeChanges(edges, changes) : edges;
  return order ? orderElements(after, order) : after;
}

/**
 * The smallest change that makes one edge into another, so that two writes to different fields add up
 * when a controlled application applies them in turn.
 */
export function changeTo(before: Edge, after: Edge): EdgeChange | undefined {
  const { changed, gone } = differingFields(before, after);
  const names = Object.keys(changed);
  if (gone.length > 0) return { id: before.id, type: 'update', item: changed, unset: gone };
  if (names.length === 0) return undefined;
  if (names.length === 1 && typeof changed['selected'] === 'boolean') {
    return selectionChange(before.id, changed['selected']);
  }
  return { id: before.id, type: 'update', item: changed };
}

/** The change that merges fields into the data of an edge, or `undefined` when they are there already. */
export function dataUpdate(edge: Edge, data: Fields): EdgeChange | undefined {
  const { changed } = differingFields(edge.data ?? {}, data);
  return edge.data && Object.keys(changed).length === 0 ? undefined : dataChange(edge.id, changed);
}

/**
 * The changes that make one list into another, see {@link listChanges}.
 *
 * @param before - the edges as they are
 * @param after - the edges as they should be, each id once
 */
export function changesBetween(before: readonly Edge[], after: readonly Edge[]): Partial<TransactionChanges> {
  const { changes, order } = listChanges(before, after, changeTo);
  return { edgeChanges: changes, ...(order && { edgeOrder: order }) };
}
