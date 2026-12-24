/*
 * Applying changes, to an array and to a keyed map.
 * Adapted from packages/system/src/changes/apply.ts of xyflow at 510a0c407862. One difference: an
 * `add` change that carries an index is inserted there, because the inverse of a removal needs it.
 */
import type {
  AddChange,
  DataChange,
  DimensionChange,
  EdgeBase,
  EdgeChange,
  NodeBase,
  NodeChange,
  PositionChange,
  RemoveChange,
  ReplaceChange,
  SelectionChange,
  UpdateChange,
} from '../model/index.js';

/** Any change of an existing element of type `T`. */
export type ElementChange<T> =
  DimensionChange | PositionChange | SelectionChange | RemoveChange | ReplaceChange<T> | UpdateChange<T> | DataChange;

/** Any change of a list of elements of type `T`: node changes and edge changes without the difference. */
export type AnyChange<T> = ElementChange<T> | AddChange<T>;

/** Changes by element. The order between elements has no meaning, except the order of the adds. */
export type ChangeGroups<T> = {
  /** At most one add per element; the last one counts. */
  adds: Map<string, AddChange<T>>;
  changes: Map<string, ElementChange<T>[]>;
};

/** Sorts a list of changes by element. */
export function groupChanges<T>(list: Iterable<AnyChange<T>>): ChangeGroups<T> {
  const groups: ChangeGroups<T> = { adds: new Map(), changes: new Map() };
  for (const change of list) {
    if (change.type === 'add') groups.adds.set(change.id, change);
    else pushChanges(groups, change.id, [change]);
  }
  return groups;
}

/** Adds changes of one element behind those it has. */
export function pushChanges<T>({ changes }: ChangeGroups<T>, id: string, more: readonly ElementChange<T>[]): void {
  const known = changes.get(id);
  if (known) known.push(...more);
  else changes.set(id, [...more]);
}

/** Whether a change removes its element. */
export const isRemoval = (change: { type: string }): change is RemoveChange => change.type === 'remove';

/** An element after its changes, or `undefined` when one of them removes it. The argument stays as it is. */
export function changeElement<T extends { id: string }>(
  element: T,
  changes: readonly ElementChange<T>[] | undefined,
): T | undefined {
  if (!changes) return element;
  return changes.some(isRemoval) ? undefined : writeChanges(element, changes);
}

/** A new element with the changes in it. The list holds no `remove`. */
export function writeChanges<T extends { id: string }>(element: T, changes: readonly ElementChange<T>[]): T {
  let next: Record<string, unknown> = Object.assign({}, element);
  for (const change of changes) {
    if (change.type === 'replace') next = { ...change.item };
    else changeFields(next, change);
  }
  return next as T;
}

function changeFields<T>(element: Record<string, unknown>, change: ElementChange<T>): void {
  switch (change.type) {
    case 'select':
      element['selected'] = change.selected;
      break;
    case 'position':
      if (change.position !== undefined) element['position'] = change.position;
      if (change.dragging !== undefined) element['dragging'] = change.dragging;
      break;
    case 'dimensions': {
      const { dimensions, setAttributes, resizing } = change;
      if (dimensions !== undefined) {
        element['measured'] = { width: dimensions.width, height: dimensions.height };
        if (setAttributes === true || setAttributes === 'width') element['width'] = dimensions.width;
        if (setAttributes === true || setAttributes === 'height') element['height'] = dimensions.height;
      }
      if (typeof resizing === 'boolean') element['resizing'] = resizing;
      break;
    }
    case 'update':
      Object.assign(element, change.item);
      for (const field of change.unset ?? []) Reflect.deleteProperty(element, field);
      break;
    case 'data':
      element['data'] = change.replace ? change.data : { ...(element['data'] as object | undefined), ...change.data };
      break;
  }
}

/** The elements after the changes. */
export function applyChanges<T extends { id: string }>(elements: readonly T[], changes: Iterable<AnyChange<T>>): T[] {
  const { adds, changes: byId } = groupChanges(changes);
  const missing = new Set(Array.from(adds.values(), ({ item }) => item.id));
  const result: T[] = [];
  for (const element of elements) {
    missing.delete(element.id);
    const next = changeElement(element, byId.get(element.id));
    if (next) result.push(next);
  }
  for (const { item, index } of adds.values()) {
    if (!missing.delete(item.id)) continue;
    const next = changeElement(item, byId.get(item.id));
    if (next) result.splice(index ?? result.length, 0, next);
  }
  return result;
}

/**
 * The nodes after the changes, with the semantics of xyflow.
 *
 * The changes of one node apply in their order, a `remove` wins over every other change, and a node
 * without a change keeps its identity and its place. Removals come first; then added nodes are
 * inserted one after another, at the `index` of their change or at the end. A node whose id exists
 * is not added again.
 *
 * @param nodes - The nodes before.
 * @param changes - A list of changes or a `NodeChangeset`.
 * @example
 * ```ts
 * nodes = applyNodeChanges(nodes, [positionChange('a', { x: 10, y: 20 }), removeChange('b')]);
 * ```
 */
export function applyNodeChanges<N extends NodeBase>(nodes: readonly N[], changes: Iterable<NodeChange<N>>): N[] {
  return applyChanges(nodes, changes as Iterable<AnyChange<N>>);
}

/**
 * The edges after the changes, with the semantics of {@link applyNodeChanges}.
 *
 * @param edges - The edges before.
 * @param changes - A list of changes or an `EdgeChangeset`.
 */
export function applyEdgeChanges<E extends EdgeBase>(edges: readonly E[], changes: Iterable<EdgeChange<E>>): E[] {
  return applyChanges(edges, changes as Iterable<AnyChange<E>>);
}

/**
 * The elements in the order of a transaction that carries one (`nodeOrder`, `edgeOrder`). Elements it
 * does not name follow behind, in the order they have; ids without an element are ignored.
 *
 * @param elements - The nodes, the edges, or their ids wrapped as `{ id }`.
 * @param order - The ids in their new order.
 */
export function orderElements<T extends { id: string }>(elements: readonly T[], order: readonly string[]): T[] {
  const rest = new Map(elements.map((element) => [element.id, element]));
  const named = order.flatMap((id) => {
    const element = rest.get(id);
    rest.delete(id);
    return element ? [element] : [];
  });
  return [...named, ...rest.values()];
}

/**
 * Applies changes to nodes or edges kept by id. It writes into `entities`, and reads and writes only
 * the entries the changes name, so its cost does not depend on the size of the map.
 *
 * The entities are those {@link applyNodeChanges} gives. A map has no positions: whoever needs an
 * order keeps it, and handles the `index` of an `add` there.
 *
 * @param entities - The nodes or the edges by id; changed in place.
 * @param changes - The changes to apply.
 */
export function applyChangesToMap<N extends NodeBase>(entities: Map<string, N>, changes: Iterable<NodeChange<N>>): void;
/** Applies changes to edges kept by id. */
export function applyChangesToMap<E extends EdgeBase>(entities: Map<string, E>, changes: Iterable<EdgeChange<E>>): void;
export function applyChangesToMap<T extends { id: string }>(
  entities: Map<string, T>,
  changes: Iterable<AnyChange<T>>,
): void {
  const { adds, changes: byId } = groupChanges(changes);
  const results: T[] = [];
  const gone: string[] = [];
  for (const [id, own] of byId) {
    const element = entities.get(id);
    if (!element) continue;
    const next = changeElement(element, own);
    if (next) results.push(next);
    if (next?.id !== id) gone.push(id);
  }
  for (const { item } of adds.values()) {
    const next = entities.has(item.id) ? undefined : changeElement(item, byId.get(item.id));
    if (next) results.push(next);
  }
  // Written last, so that a change that gives an element another id does not hide one from the reads above.
  for (const id of gone) entities.delete(id);
  for (const next of results) entities.set(next.id, next);
}
