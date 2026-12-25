import { replaceChange, updateChange, type Node, type NodeChange, type TransactionChanges } from '@wireloom/kernel';
import { listChanges } from '../../utils/list-changes';
import { shallowEqual } from '../../utils/shallow-equal';

type Fields = Readonly<Record<string, unknown>>;

/** What the changes of a node may have, whatever their type. */
type AnyFields = Fields & {
  readonly item?: object;
  readonly unset?: readonly string[];
  readonly dimensions?: object;
  readonly setAttributes?: boolean | string;
};

/** The fields that have the same name in a change as in a node. */
const ownFields = ['position', 'dragging', 'resizing', 'selected', 'data'];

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
 * The changes that turn one list of nodes into another, see {@link listChanges}.
 *
 * @param duplicate - hears of an id that is in the new list twice
 */
export function changesBetween(
  before: readonly Node[],
  after: readonly Node[],
  duplicate: (id: string) => void,
): Partial<TransactionChanges> {
  const { changes, order } = listChanges(before, after, changeBetween, duplicate);
  return { nodeChanges: changes, ...(order && { nodeOrder: order }) };
}

/** The fields a change writes: what an array of the application must not overwrite while a drag runs. */
export function writtenFields(change: NodeChange): readonly string[] {
  if (change.type === 'add') return [];
  const fields = change as AnyFields;
  const { item, unset, dimensions, setAttributes } = fields;
  const attributes = setAttributes === true ? ['width', 'height'] : setAttributes ? [setAttributes] : [];
  return [
    ...ownFields.filter((field) => fields[field] !== undefined),
    ...Object.keys(item ?? {}),
    ...(unset ?? []),
    ...(dimensions ? ['measured', ...attributes] : []),
  ];
}
