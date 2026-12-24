import {
  applyEdgeChanges,
  applyNodeChanges,
  type CommittedTransaction,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type TransactionChanges,
} from '@wireloom/kernel';
import type { EdgesState, NodesState } from '@wireloom/primitives';

type Fields = Record<string, unknown>;
/** A node or an edge, whichever it is. */
interface Identified {
  readonly id: string;
}
type Apply<Change> = (elements: Identified[], changes: readonly Change[]) => (Identified & Fields)[];

const isRecord = (value: unknown): value is Fields => {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/** Whether two values have the same content: an application may keep its elements in a store that copies them. */
function same(one: unknown, other: unknown): boolean {
  if (Object.is(one, other)) return true;
  if (Array.isArray(one) && Array.isArray(other)) {
    return one.length === other.length && one.every((value, index) => same(value, other[index]));
  }
  if (!isRecord(one) || !isRecord(other)) return false;
  const keys = Object.keys(one);
  return keys.length === Object.keys(other).length && keys.every((key) => key in other && same(one[key], other[key]));
}

function byId<Change extends Identified>(changes: readonly Change[]): Map<string, Change[]> {
  const groups = new Map<string, Change[]>();
  for (const change of changes) {
    const group = groups.get(change.id);
    if (group) group.push(change);
    else groups.set(change.id, [change]);
  }
  return groups;
}

/**
 * What a field is after the step is taken back: its old value, unless somebody has written it since the step. In
 * `data` each key counts by itself.
 *
 * @param now - the value now
 * @param made - the value the step has left
 * @param old - the value from before the step
 */
function takeBack(field: string, now: unknown, made: unknown, old: unknown): unknown {
  if (same(now, made)) return old;
  const [current = {}, written = {}, before = {}] = [now, made, old];
  if (field !== 'data' || !isRecord(current) || !isRecord(written) || !isRecord(before)) return now;
  const keys = new Set([...Object.keys(current), ...Object.keys(written), ...Object.keys(before)]);
  const next = [...keys].flatMap((key) => {
    const value = takeBack('', current[key], written[key], before[key]);
    return value === undefined ? [] : [[key, value] as const];
  });
  return next.length > 0 || old !== undefined ? Object.fromEntries(next) : undefined;
}

/** What of the changes that take a step back is still to be done, for the nodes or for the edges. */
function ownChanges<Change extends NodeChange | EdgeChange>(
  made: readonly Change[],
  inverse: readonly Change[],
  current: (id: string) => Identified | undefined,
  apply: Apply<Change>,
): Change[] {
  const madeOf = byId(made);
  return [...byId(inverse)].flatMap(([id, changes]) => {
    const now = current(id) as Fields | undefined;
    // The inverse has a single change for an element that comes or goes.
    if (changes.some(({ type }) => type === 'add')) return now ? [] : changes;
    if (!now) return [];
    if (changes.some(({ type }) => type === 'remove')) return changes;

    // The element as far as the step knows it, before and after.
    const [old] = apply([{ id }], changes);
    const [written] = old ? apply([old], madeOf.get(old.id) ?? []) : [];
    if (!old || !written) return [];
    const item: Fields = {};
    const unset: string[] = [];
    let whole = true;
    for (const field of new Set([...Object.keys(old), ...Object.keys(written)])) {
      const next = takeBack(field, now[field], written[field], old[field]);
      whole &&= same(next, old[field]);
      if (same(next, now[field])) continue;
      if (next === undefined) unset.push(field);
      else item[field] = next;
    }
    if (unset.length === 0 && Object.keys(item).length === 0) return [];
    if (whole) return changes;
    const rest: NodeChange | EdgeChange = { id, type: 'update', item, ...(unset.length > 0 && { unset }) };
    return [rest as Change];
  });
}

/**
 * The changes that take back a transaction, and nothing that anybody else has done since: another participant, a
 * transaction the filter has left out, or the application in its own array. A field comes back only where it still
 * has the value the transaction has written, and an element that is gone stays gone.
 *
 * @param transaction - the last one of its step that is not taken back yet
 * @param nodes - the nodes now
 * @param edges - the edges now
 */
export function ownPart(
  { nodeChanges, edgeChanges, inverse }: CommittedTransaction,
  nodes: NodesState,
  edges: EdgesState,
): TransactionChanges {
  // Not `edge(id)`: it has the default options filled in, which nobody has written.
  const edgesNow = new Map(inverse.edgeChanges.length > 0 ? edges.list().map((edge) => [edge.id, edge]) : []);
  return {
    ...inverse,
    nodeChanges: ownChanges(
      nodeChanges,
      inverse.nodeChanges,
      (id) => nodes.node(id),
      (elements, changes) => applyNodeChanges(elements as Node[], changes) as (Node & Fields)[],
    ),
    edgeChanges: ownChanges(
      edgeChanges,
      inverse.edgeChanges,
      (id) => edgesNow.get(id),
      (elements, changes) => applyEdgeChanges(elements as Edge[], changes) as (Edge & Fields)[],
    ),
  };
}
