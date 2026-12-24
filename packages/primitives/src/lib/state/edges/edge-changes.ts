import {
  addChange,
  applyEdgeChanges,
  dataChange,
  orderElements,
  removeChange,
  selectionChange,
  type Edge,
  type EdgeChange,
  type TransactionChanges,
} from '@wireloom/kernel';
import { sameItems } from '../../utils/equality';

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

/** The fields that differ: with their new value, or absent now. */
export function differingFields(before: object, after: object): { changed: Record<string, unknown>; gone: string[] } {
  const old = before as Fields;
  const changed = Object.entries(after).filter(([name, value]) => !(name in old) || !Object.is(old[name], value));
  return { changed: Object.fromEntries(changed), gone: Object.keys(old).filter((name) => !(name in after)) };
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
 * The changes that make one list into another. No change says that edges which stay have changed places,
 * so the order comes with them when they have.
 *
 * @param before - the edges as they are
 * @param after - the edges as they should be, each id once
 */
export function changesBetween(before: readonly Edge[], after: readonly Edge[]): Partial<TransactionChanges> {
  const old = new Map(before.map((edge) => [edge.id, edge]));
  const ids = new Set(after.map(({ id }) => id));
  const staying = after.flatMap(({ id }) => (old.has(id) ? [id] : []));
  const lastStaying = after.findIndex(({ id }) => id === staying.at(-1));
  const edgeChanges: EdgeChange[] = before.flatMap(({ id }) => (ids.has(id) ? [] : [removeChange(id)]));
  for (const [index, edge] of after.entries()) {
    const known = old.get(edge.id);
    const change = known ? changeTo(known, edge) : { ...addChange(edge), ...(index < lastStaying && { index }) };
    if (change) edgeChanges.push(change);
  }
  const reordered = !sameItems(
    before.flatMap(({ id }) => (ids.has(id) ? [id] : [])),
    staying,
  );
  return { edgeChanges, ...(reordered && { edgeOrder: [...ids] }) };
}
