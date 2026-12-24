/* The inverse of a list of changes. Upstream has no counterpart. */
import type { EdgeBase, EdgeChange, NodeBase, NodeChange } from '../model/index.js';
import { changeElement, groupChanges, type AnyChange, type ElementChange } from './apply.js';
import { addChange, removeChange } from './changes.js';
import { collectWrites, writesToChanges, type FieldWrite, type FieldWrites } from './fields.js';

/**
 * The changes that undo `changes`: applied to what `applyNodeChanges` makes of `before`, they give
 * `before` back, order included.
 *
 * A removed node inverts to an `add` with its old value and its old index, and a write to a field to
 * the same type of change with the old value. A write to a field that was absent inverts to an `update`
 * that takes the field away again (`unset`), so undoing it leaves the other fields as they are by then.
 * A change that is no change is left out.
 *
 * The ids must be unique before and after. The one list that has no inverse removes an element and
 * gives its id to another one.
 *
 * @param changes - The changes to undo.
 * @param before - The nodes before the changes were applied.
 * @example
 * ```ts
 * const undo = invert(changes, nodes);
 * const next = applyNodeChanges(nodes, changes);
 * applyNodeChanges(next, undo); // equals nodes
 * ```
 */
export function invert<N extends NodeBase>(changes: Iterable<NodeChange<N>>, before: readonly N[]): NodeChange<N>[];
/** The changes that undo changes of edges. */
export function invert<E extends EdgeBase>(changes: Iterable<EdgeChange<E>>, before: readonly E[]): EdgeChange<E>[];
export function invert<T extends { id: string }>(
  changes: Iterable<AnyChange<T>>,
  before: readonly T[],
): AnyChange<T>[] {
  const { adds, changes: byId } = groupChanges(changes);
  const added = new Map(Array.from(adds.values(), ({ item }) => [item.id, item]));
  const restored: AnyChange<T>[] = [];
  const returned: AnyChange<T>[] = [];
  for (const [index, element] of before.entries()) {
    added.delete(element.id);
    const own = byId.get(element.id);
    if (!own) continue;
    const after = changeElement(element, own);
    if (after) restored.push(...restoreElement(element, after, own));
    else returned.push({ ...addChange(element), index });
  }
  const removed: AnyChange<T>[] = [];
  for (const item of added.values()) {
    const after = changeElement(item, byId.get(item.id));
    if (after) removed.push(removeChange(after.id));
  }
  return [...removed, ...restored, ...returned];
}

/** The changes that turn `after` into `before` again, given the changes that led from one to the other. */
function restoreElement<T extends { id: string }>(
  before: T,
  after: T,
  changes: readonly ElementChange<T>[],
): ElementChange<T>[] {
  const whole: ElementChange<T>[] = [{ id: after.id, type: 'replace', item: before }];
  if (changes.some(({ type }) => type === 'replace')) return whole;

  const { fields, unset, data } = collectWrites(changes);
  const old = before as Record<string, unknown>;
  const current = after as Record<string, unknown>;
  const writes: FieldWrites = { fields: new Map(), unset: new Set() };
  const touched: Touch[] = [
    ...Array.from(fields, ([field, { by }]) => ({ field, by })),
    ...Array.from(unset, (field) => ({ field })),
    ...(data ? [{ field: 'data' }] : []),
  ];
  for (const { field, by = 'update' } of touched) {
    if (!(field in old)) {
      if (field in current) writes.unset.add(field);
      continue;
    }
    // There, and `undefined`: no change says that in JSON.
    if (old[field] === undefined) return whole;
    if (field === 'data') writes.data = { data: old['data'] as Record<string, unknown>, replace: true };
    else if (!Object.is(old[field], current[field])) writes.fields.set(field, { value: old[field], by });
  }
  return writesToChanges(after.id, writes);
}

/** A field some change wrote or took away. */
type Touch = { field: string; by?: FieldWrite['by'] };
