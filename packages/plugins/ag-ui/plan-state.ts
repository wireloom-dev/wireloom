import {
  addChange,
  dataChange,
  positionChange,
  removeChange,
  updateChange,
  type AgentAccess,
  type Edge,
  type FlowProjection,
  type FlowToolIssue,
  type JsonValue,
  type Node,
  type TransactionChanges,
  type XYPosition,
} from '@wireloom/kernel';
import { Refused, has, isObject, toPointer, type JsonObject } from './json';
import type { TypeIssues } from '@wireloom/primitives/agent-tools';
import { differenceOf, mergeElement, notShared, viewOf, type ElementKind } from './shared-elements';

/** The diagram as an agent sees it. A list is missing when the application does not let agents read it. */
export type StateDocument = Readonly<Partial<Record<ElementKind, JsonObject>>>;

/** The elements of the application by id. */
export interface Elements {
  readonly nodes: ReadonlyMap<string, Node>;
  readonly edges: ReadonlyMap<string, Edge>;
}

/** A node that gets another position, and another parent when `parentId` is there. */
export interface Move {
  readonly id: string;
  readonly position: XYPosition;
  /** The new parent, `null` for none. */
  readonly parentId?: string | null;
}

/** Fields of an element that change. */
export interface FieldEdit {
  readonly id: string;
  readonly item: Readonly<Record<string, unknown>>;
  readonly unset: readonly string[];
  readonly data?: Record<string, unknown>;
  /** Whether `data` is all there is, because a field of it was taken away. */
  readonly replace: boolean;
}

/** What has to happen so that the diagram becomes what an agent wants. */
export interface StatePlan {
  /** What the agent has left out. */
  readonly remove: Readonly<Record<ElementKind, readonly string[]>>;
  /** The parents before their children. */
  readonly addNodes: readonly Node[];
  readonly addEdges: readonly Edge[];
  readonly editNodes: readonly FieldEdit[];
  readonly editEdges: readonly FieldEdit[];
  readonly moves: readonly Move[];
  /** Edges that end somewhere else now. */
  readonly reconnect: readonly { readonly before: Edge; readonly after: Edge }[];
}

const ends = ['source', 'target', 'sourceHandle', 'targetHandle'] as const;

/**
 * Finds out what a new document means for the diagram. It decides nothing about flags, extents and guards.
 *
 * @param elements - the diagram of the application
 * @param seen - the document the agent had, made of `elements`
 * @param wanted - the document the agent wants
 * @param projection - what an agent may see
 * @param typeIssues - checks the types, and what their `data` holds
 * @param access - how much the application trusts the agent
 * @throws Refused when the new document is not a diagram, or writes what the agent does not see
 */
export function planState(
  elements: Elements,
  seen: StateDocument,
  wanted: JsonValue,
  projection?: FlowProjection,
  typeIssues?: TypeIssues,
  access?: AgentAccess,
): StatePlan {
  if (!isObject(wanted)) throw new Refused([{ path: '', message: 'must be an object with `nodes` and `edges`' }]);
  const issues: FlowToolIssue[] = Object.keys(wanted)
    .filter((name) => !has(seen, name))
    .map((name) => ({ path: toPointer(name), message: notShared }));
  const listOf = (kind: ElementKind): JsonObject => {
    const list = wanted[kind];
    if (seen[kind] === undefined || isObject(list)) return isObject(list) ? list : {};
    issues.push({ path: toPointer(kind), message: `must be an object with the ${kind} by their ids` });
    return {};
  };
  const [nodes, edges] = [listOf('nodes'), listOf('edges')];
  if (issues.length > 0) throw new Refused(issues);

  /** The elements that are not the same any more. */
  const compare = <Element extends Node | Edge>(
    kind: ElementKind,
    all: ReadonlyMap<string, Element>,
    next: JsonObject,
  ): { removed: string[]; added: Element[]; changed: [before: Element, after: Element][] } => {
    const known = seen[kind] ?? {};
    const added: Element[] = [];
    const changed: [Element, Element][] = [];
    for (const id of Object.keys(next)) {
      const [view, value] = [known[id], next[id]];
      if (value === undefined || value === view) continue;
      const real = all.get(id);
      const isKnown = has(known, id);
      if (id === '' || (real && !isKnown)) {
        issues.push({ path: toPointer(kind, id), message: 'This id cannot be used.' });
        continue;
      }
      const edit = { kind, id, real, seen: isObject(view) ? view : undefined, wanted: value };
      const after = mergeElement(edit, projection, issues, typeIssues, access) as Element | undefined;
      if (!after) continue;
      if (real) changed.push([real, after]);
      else added.push(after);
    }
    return { removed: Object.keys(known).filter((id) => !has(next, id)), added, changed };
  };

  const nodePlan = compare('nodes', elements.nodes, nodes);
  const edgePlan = compare('edges', elements.edges, edges);

  const moves: Move[] = [];
  const editNodes: FieldEdit[] = [];
  for (const [before, after] of nodePlan.changed) {
    const { item, unset } = differenceOf('nodes', before, after, access);
    const { position, parentId, data, ...fields } = item;
    const isOrphaned = unset.includes('parentId');
    if (position !== undefined || parentId !== undefined || isOrphaned) {
      moves.push({
        id: before.id,
        position: after.position,
        ...((parentId !== undefined || isOrphaned) && { parentId: after.parentId ?? null }),
      });
    }
    const edit = editOf(
      before,
      after,
      fields,
      unset.filter((name) => name !== 'parentId'),
      data !== undefined,
    );
    if (edit) editNodes.push(edit);
  }

  const reconnect: { before: Edge; after: Edge }[] = [];
  const editEdges: FieldEdit[] = [];
  for (const [before, after] of edgePlan.changed) {
    const { item, unset } = differenceOf('edges', before, after, access);
    const { data, ...fields } = item;
    // `null` and nothing are the same handle.
    const isElsewhere = ends.some((name) => (before[name] ?? null) !== (after[name] ?? null));
    if (isElsewhere) reconnect.push({ before, after });
    const isEnd = (name: string): boolean => ends.some((end) => end === name);
    const others = Object.fromEntries(Object.entries(fields).filter(([name]) => !isEnd(name)));
    const edit = editOf(
      before,
      after,
      others,
      unset.filter((name) => !isEnd(name)),
      data !== undefined,
    );
    if (edit) editEdges.push(edit);
  }

  const inDiagram = (id: string): boolean => (seen.nodes ? has(nodes, id) : elements.nodes.has(id));
  const mustExist = (kind: ElementKind, id: string, field: string, nodeId: string | null | undefined): void => {
    if (nodeId == null || inDiagram(nodeId)) return;
    issues.push({ path: toPointer(kind, id, field), message: 'There is no node with this id.' });
  };
  for (const { id, parentId } of [...nodePlan.added, ...moves]) mustExist('nodes', id, 'parentId', parentId);
  for (const { id, source, target } of [...edgePlan.added, ...reconnect.map(({ after }) => after)]) {
    mustExist('edges', id, 'source', source);
    mustExist('edges', id, 'target', target);
  }
  issues.push(...circles(elements.nodes, nodePlan.added, moves));
  if (issues.length > 0) throw new Refused(issues);

  return {
    remove: { nodes: nodePlan.removed, edges: edgePlan.removed },
    addNodes: parentsFirst(nodePlan.added),
    addEdges: edgePlan.added,
    editNodes,
    editEdges,
    moves,
    reconnect,
  };
}

function editOf(
  before: Node | Edge,
  after: Node | Edge,
  item: Readonly<Record<string, unknown>>,
  unset: readonly string[],
  hasData: boolean,
): FieldEdit | undefined {
  const [was, is] = [before.data ?? {}, after.data ?? {}];
  const replace = Object.keys(was).some((name) => !Object.hasOwn(is, name));
  const data = replace
    ? is
    : Object.fromEntries(Object.entries(is).filter(([name, value]) => Reflect.get(was, name) !== value));
  if (!hasData && unset.length + Object.keys(item).length === 0) return undefined;
  return { id: before.id, item, unset, replace, ...(hasData && { data }) };
}

/** The nodes that would be inside of themselves. */
function circles(
  known: ReadonlyMap<string, Node>,
  added: readonly Node[],
  moves: readonly Move[],
): readonly FlowToolIssue[] {
  const parents = new Map<string, string | undefined>();
  for (const { id, parentId } of added) parents.set(id, parentId);
  for (const { id, parentId } of moves) if (parentId !== undefined) parents.set(id, parentId ?? undefined);
  /** The nodes whose parents have an end. */
  const fine = new Set<string>();
  const issues: FlowToolIssue[] = [];
  for (const start of parents.keys()) {
    const path = new Set<string>();
    let id: string | undefined = start;
    while (id !== undefined && !fine.has(id) && !path.has(id)) {
      path.add(id);
      id = parents.has(id) ? parents.get(id) : known.get(id)?.parentId;
    }
    if (id !== undefined && path.has(id)) {
      issues.push({ path: toPointer('nodes', start, 'parentId'), message: 'A node cannot be inside of itself.' });
      // One is enough: the others lead to the same circle.
      break;
    }
    for (const each of path) fine.add(each);
  }
  return issues;
}

function parentsFirst(nodes: readonly Node[]): Node[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const ordered = new Set<Node>();
  for (const node of nodes) {
    const line: Node[] = [];
    for (let each: Node | undefined = node; each && !ordered.has(each); each = byId.get(each.parentId ?? '')) {
      line.push(each);
    }
    for (const each of line.reverse()) ordered.add(each);
  }
  return [...ordered];
}

/** The changes that set the fields of an edit. */
export function fieldChanges<Element extends Node | Edge>({ id, item, unset, data, replace }: FieldEdit) {
  return [
    ...(data ? [replace ? dataChange(id, data, true) : dataChange(id, data)] : []),
    ...(unset.length + Object.keys(item).length > 0
      ? [{ ...updateChange<Element>(id, item as Partial<Element>), ...(unset.length > 0 && { unset }) }]
      : []),
  ];
}

/** The change that gives an edge other ends. */
export const endsChange = ({ id, source, target, sourceHandle = null, targetHandle = null }: Edge) =>
  updateChange<Edge>(id, { source, target, sourceHandle, targetHandle });

/** The change that puts a node into another parent. */
export function parentChange({ id, position, parentId }: Move) {
  return parentId == null
    ? { ...updateChange<Node>(id, { position }), unset: ['parentId'] }
    : updateChange<Node>(id, { position, parentId });
}

/**
 * A plan as changes, where no option and no guard of the flow has a say. Applied to the diagram, they give what the
 * JSON Patch gives when it is applied to the shared state.
 *
 * @param plan - what has to happen
 */
export function toChanges(plan: StatePlan): TransactionChanges {
  return {
    nodeChanges: [
      ...plan.remove.nodes.map(removeChange),
      ...plan.addNodes.map((node) => addChange(node)),
      ...plan.editNodes.flatMap((edit) => fieldChanges<Node>(edit)),
      ...plan.moves.map((move) =>
        move.parentId === undefined ? positionChange(move.id, move.position) : parentChange(move),
      ),
    ],
    edgeChanges: [
      ...plan.remove.edges.map(removeChange),
      ...plan.addEdges.map((edge) => addChange(edge)),
      ...plan.editEdges.flatMap((edit) => fieldChanges<Edge>(edit)),
      ...plan.reconnect.map(({ after }) => endsChange(after)),
    ],
  };
}

/** Makes the documents of a diagram. An element is projected again only when it has changed. */
export class StateViews {
  private readonly known = new WeakMap<object, JsonObject | false>();

  constructor(private readonly projection: FlowProjection | undefined) {}

  /** A list of the document. An element whose id the agent may not see is not in it. */
  listOf(kind: ElementKind, elements: readonly (Node | Edge)[]): Record<string, JsonObject> {
    // Defined, not assigned: an id may be `__proto__`.
    return Object.fromEntries(
      elements.flatMap((element) => {
        const view = this.of(kind, element);
        return view ? [[element.id, view]] : [];
      }),
    );
  }

  /** One element as an agent sees it. */
  of(kind: ElementKind, element: Node | Edge): JsonObject | undefined {
    let view = this.known.get(element);
    if (view === undefined) {
      view = viewOf(kind, element, this.projection) ?? false;
      this.known.set(element, view);
    }
    return view || undefined;
  }
}
