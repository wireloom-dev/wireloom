import {
  addChange,
  removeChange,
  replaceChange,
  updateChange,
  type Node,
  type NodeChange,
  type TransactionChanges,
} from '@wireloom/kernel';
import { shallowEqual } from '../../utils/shallow-equal';

type Fields = Readonly<Record<string, unknown>>;

/** Two positions with the same numbers are the same. `data` is compared by identity: its owner decides what is new. */
const sameField = (field: string, a: unknown, b: unknown): boolean =>
  Object.is(a, b) || (field !== 'data' && shallowEqual(a, b));

/** The entries of `after` that differ from `before`. */
function differing(before: Fields, after: Fields): Fields {
  return Object.fromEntries(Object.entries(after).filter(([field, value]) => !sameField(field, before[field], value)));
}

/**
 * The smallest change that turns one node into the other, or `undefined` when they say the same.
 * Small changes add up: an application that applies them in order loses none (ADR-0021).
 */
export function changeBetween(before: Node, after: Node): NodeChange | undefined {
  if (before.id !== after.id) return { ...replaceChange(after), id: before.id };
  const item = differing(before, after);
  const unset = Object.entries(before).flatMap(([field, value]) =>
    value === undefined || field in after ? [] : [field],
  );
  if (unset.length > 0) return { ...updateChange<Node>(before.id, item), unset };
  return Object.keys(item).length > 0 ? updateChange<Node>(before.id, item) : undefined;
}

/**
 * The changes that turn one list of nodes into another. The order is part of them only when nodes that
 * stay have changed places; a node that comes in between has the index in its `add`.
 *
 * @param duplicate - hears of an id that is in the new list twice; the last node with it wins, in the place of the first
 */
export function changesBetween(
  before: readonly Node[],
  after: readonly Node[],
  duplicate: (id: string) => void,
): Partial<TransactionChanges> {
  const known = new Map(before.map((node) => [node.id, node]));
  const next = new Map<string, Node>();
  for (const node of after) {
    if (next.has(node.id)) duplicate(node.id);
    next.set(node.id, node);
  }

  const nodeChanges: NodeChange[] = [];
  const stayed = before.flatMap(({ id }) => (next.has(id) ? [id] : []));
  for (const { id } of before) if (!next.has(id)) nodeChanges.push(removeChange(id));
  let index = 0;
  let kept = 0;
  let reordered = false;
  for (const [id, node] of next) {
    const old = known.get(id);
    if (old) {
      if (stayed[kept] !== id) reordered = true;
      kept += 1;
      const change = old === node ? undefined : changeBetween(old, node);
      if (change) nodeChanges.push(change);
    } else {
      // Behind the last one that stays, the end is the right place without an index.
      nodeChanges.push(kept < stayed.length ? { ...addChange(node), index } : addChange(node));
    }
    index += 1;
  }
  return reordered ? { nodeChanges, nodeOrder: [...next.keys()] } : { nodeChanges };
}

/** The fields a change writes: what an array of the application must not overwrite while a drag runs. */
export function writtenFields(change: NodeChange): readonly string[] {
  switch (change.type) {
    case 'position':
      return [
        ...(change.position === undefined ? [] : ['position']),
        ...(change.dragging === undefined ? [] : ['dragging']),
      ];
    case 'dimensions': {
      const { dimensions, resizing, setAttributes } = change;
      const attributes = setAttributes === true ? ['width', 'height'] : setAttributes ? [setAttributes] : [];
      return [...(dimensions ? ['measured', ...attributes] : []), ...(resizing === undefined ? [] : ['resizing'])];
    }
    case 'select':
      return ['selected'];
    case 'data':
      return ['data'];
    case 'update':
      return [...Object.keys(change.item), ...(change.unset ?? [])];
    case 'replace':
      return Object.keys(change.item);
    default:
      return [];
  }
}
