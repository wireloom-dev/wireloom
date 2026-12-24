import {
  addChange,
  orderElements,
  removeChange,
  updateChange,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type TransactionChanges,
} from '@wireloom/kernel';

/** The nodes and edges of a flow at one moment. Never changed, only replaced. */
export interface Graph {
  readonly nodes: readonly Node[];
  readonly edges: readonly Edge[];
}

/** An element that is there. */
interface Element {
  readonly id: string;
}
type Fields = Readonly<Record<string, unknown>>;

/** The old list when the new one has the same objects in the same places, so that it can be compared by identity. */
export const keep = <T>(before: readonly T[], after: readonly T[]): readonly T[] =>
  before.length === after.length && after.every((element, index) => element === before[index]) ? before : after;

/** The fields one element has to get and to lose to become the other. Nothing when there are none. */
function difference(before: Element, after: Element) {
  const [old, next] = [before as Element & Fields, after as Element & Fields];
  const item = Object.fromEntries(Object.entries(next).filter(([field, value]) => !Object.is(old[field], value)));
  const unset = Object.keys(old).filter((field) => !(field in next));
  return Object.keys(item).length + unset.length > 0
    ? { ...updateChange<Element>(before.id, item), ...(unset.length > 0 && { unset }) }
    : undefined;
}

/** What turns one list into the other. An element that is in both and is the same object costs a look. */
function listChanges(before: readonly Element[], after: readonly Element[]) {
  if (before === after) return { changes: [] };
  const known = new Map(before.map((element) => [element.id, element]));
  const left = new Set(after.map(({ id }) => id));
  const changes: object[] = before.filter(({ id }) => !left.has(id)).map(({ id }) => removeChange(id));
  const stayed = before.filter(({ id }) => left.has(id)).map(({ id }) => id);
  for (const [index, element] of after.entries()) {
    const old = known.get(element.id);
    const change = old ? difference(old, element) : { ...addChange(element), index };
    if (!old) stayed.splice(index, 0, element.id);
    if (change) changes.push(change);
  }
  const order = after.map(({ id }) => id);
  return { changes, ...(order.some((id, index) => id !== stayed[index]) && { order }) };
}

/** The smallest changes that turn one graph into the other. */
export function changesBetween(before: Graph, after: Graph): TransactionChanges {
  const nodes = listChanges(before.nodes, after.nodes);
  const edges = listChanges(before.edges, after.edges);
  return {
    nodeChanges: nodes.changes as NodeChange[],
    edgeChanges: edges.changes as EdgeChange[],
    ...(nodes.order && { nodeOrder: nodes.order }),
  };
}

/**
 * The nodes with each parent before its children, and otherwise in the order they have. A parent that comes too late
 * moves up to its first child.
 *
 * The flow keeps this order by itself. A `controlled` application, which orders its own array, calls it after it has
 * applied the changes.
 *
 * @param nodes - the nodes
 *
 * @example
 * ```ts
 * this.nodes.update((nodes) => parentsFirst(applyNodeChanges(nodes, changes)));
 * ```
 */
export function parentsFirst<NodeType extends Node>(nodes: readonly NodeType[]): NodeType[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const order = new Set<string>();
  for (const node of nodes) {
    // From the node to its topmost ancestor. Nodes that are each other's parent end the walk.
    const line = new Set<string>();
    for (let next: NodeType | undefined = node; next && !order.has(next.id) && !line.has(next.id);) {
      line.add(next.id);
      next = next.parentId === undefined ? undefined : byId.get(next.parentId);
    }
    for (const id of [...line].reverse()) order.add(id);
  }
  return orderElements(nodes, [...order]);
}
