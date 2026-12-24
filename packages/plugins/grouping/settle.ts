import type { Edge, Node } from '@wireloom/kernel';
import { keep, type Graph } from './graph';
import {
  edgeMark,
  isMarked,
  nodeMark,
  patched,
  withEdgeMark,
  withNodeMark,
  without,
  type EdgeMark,
  type EndMark,
  type NodeMark,
  type Side,
} from './marks';

/** Where one end of an edge belongs. */
type End = Pick<EndMark, 'id' | 'handle'>;

interface Entry {
  readonly node: Node;
  mark: NodeMark | undefined;
}

/**
 * Makes a graph show what the marks of its collapsed nodes say: what is inside a collapsed node is hidden, and an edge
 * from there to the outside ends at the collapsed node. It works out everything anew from the marks, so it repairs
 * what has come, gone or changed in between, and a graph that is in order stays the same object.
 *
 * @param graph - the nodes and edges
 * @param known - whether a node was there before, to tell a deleted end of an edge from one that never was
 */
export function settle(graph: Graph, known: (id: string) => boolean = () => false): Graph {
  if (!graph.nodes.some(isMarked) && !graph.edges.some(isMarked)) return graph;
  const entries = new Map<string, Entry>(graph.nodes.map((node) => [node.id, { node, mark: nodeMark(node) }]));
  const copies = new Map<string, string>();
  for (const [id, { mark }] of entries) if (mark && mark.id !== id) copies.set(mark.id, id);
  adoptCopies(entries, copies);
  openEmpty(entries);

  /** The collapsed node that hides a node: the one it follows, or an ancestor, or the one an ancestor follows. */
  const ownerOf = (id: string): string | undefined => {
    const seen = new Set<string>();
    for (let at: string | undefined = id; at !== undefined && !seen.has(at); at = entries.get(at)?.node.parentId) {
      seen.add(at);
      const mark = entries.get(at)?.mark;
      if (at !== id && mark?.collapsed === 'children') return at;
      if (mark?.in !== undefined) return mark.in;
    }
    return undefined;
  };
  const shownBy = new Map<string, string>();
  /** The node that is seen in the place of a node, which may be itself. */
  const shownAt = (id: string): string => {
    const line = new Set([id]);
    let at = id;
    for (let next = ownerOf(id); next !== undefined && !line.has(next); next = ownerOf(next)) {
      line.add((at = next));
    }
    shownBy.set(id, at);
    return at;
  };

  const nodes = Array.from(entries, ([id, entry]) => settleNode(entry, ownerOf(id) !== undefined));
  const ends = new EndFinder(entries, copies, (id) => shownBy.get(id) ?? shownAt(id), known);
  const edges = graph.edges.flatMap((edge) => settleEdge(edge, ends));
  const settled = { nodes: keep(graph.nodes, nodes), edges: keep(graph.edges, edges) };
  return settled.nodes === graph.nodes && settled.edges === graph.edges ? graph : settled;
}

/** A copy refers to copies, and an original to a node that is still collapsed. Any other reference goes. */
function adoptCopies(entries: ReadonlyMap<string, Entry>, copies: ReadonlyMap<string, string>): void {
  for (const [id, entry] of entries) {
    const { mark } = entry;
    if (!mark) continue;
    const to = mark.in;
    if (to === undefined) {
      if (mark.id !== id) entry.mark = { ...mark, id };
      continue;
    }
    const root = mark.id !== id || !entries.has(to) ? copies.get(to) : to;
    if (root !== undefined && root !== id && entries.get(root)?.mark?.collapsed === 'edges') {
      if (mark.id !== id || root !== to) entry.mark = { ...mark, id, in: root };
    } else {
      entry.mark = { ...without(mark, 'in', 'offset'), id };
    }
  }
}

/** A node that hides what follows it is open again when nothing of that is left, as in a copy of it alone. */
function openEmpty(entries: ReadonlyMap<string, Entry>): void {
  const used = new Set(Array.from(entries.values(), ({ mark }) => mark?.in));
  for (const [id, entry] of entries) {
    if (entry.mark?.collapsed === 'edges' && !used.has(id)) entry.mark = without(entry.mark, 'collapsed');
  }
}

function settleNode({ node, mark }: Entry, isInside: boolean): Node {
  let next = node;
  let own = mark;
  if (isInside) {
    own = mark?.hidden === undefined ? { ...mark, id: node.id, hidden: node.hidden ?? null } : mark;
    // What nobody sees must not be moved or deleted with the selection.
    if (!node.hidden || node.selected) next = { ...node, hidden: true, ...(node.selected && { selected: false }) };
  } else if (mark?.hidden !== undefined) {
    next = patched(node, { hidden: mark.hidden ?? undefined });
    own = without(mark, 'hidden');
  }
  if (own && !own.collapsed && own.hidden === undefined) own = undefined;
  return own === nodeMark(node) ? next : withNodeMark(next, own);
}

/** Finds out where the ends of an edge belong and where they are shown. */
class EndFinder {
  constructor(
    private readonly entries: ReadonlyMap<string, Entry>,
    private readonly copies: ReadonlyMap<string, string>,
    readonly shownAt: (id: string) => string,
    private readonly known: (id: string) => boolean,
  ) {}

  /** Where one end belongs. `undefined` when that node was deleted. */
  find(edge: Edge, mark: EdgeMark | undefined, side: Side): End | undefined {
    const at = edge[side];
    const end = mark?.[side];
    const isCopy = end !== undefined && end.shown !== at && this.copies.get(end.shown) === at;
    if (end && (isCopy || end.shown === at)) {
      const copy = isCopy || !this.entries.has(end.id) ? this.copies.get(end.id) : undefined;
      const id = copy ?? end.id;
      const isThere = this.entries.has(id);
      // A copy of an edge without the node it belongs to stays with what it was shown at.
      if (isThere && (!isCopy || copy !== undefined || this.shownAt(id) === at)) return { ...end, id };
      if (!isThere && !isCopy && this.known(id)) return undefined;
    }
    if (mark && !this.entries.has(at) && this.known(at)) return undefined;
    const handle = edge[`${side}Handle`];
    return { id: at, ...(handle !== undefined && { handle }) };
  }
}

/** The edge as it has to be, or nothing when a node it belongs to was deleted. */
function settleEdge(edge: Edge, ends: EndFinder): Edge[] {
  const mark = edgeMark(edge);
  const source = ends.find(edge, mark, 'source');
  const target = ends.find(edge, mark, 'target');
  if (!source || !target) return [];
  const [from, to] = [ends.shownAt(source.id), ends.shownAt(target.id)];
  // Both ends at one collapsed node: it would be a loop, so it is hidden and keeps its ends.
  const isInside = from === to && (from !== source.id || to !== target.id);
  if (!mark && !isInside && from === source.id && to === target.id) return [edge];

  const start = placeEnd('source', source, isInside ? source.id : from);
  const end = placeEnd('target', target, isInside ? target.id : to);
  const kept = mark?.hidden;
  const own: EdgeMark = {
    ...((mark ? mark.bare : edge.data === undefined) && { bare: true }),
    ...(isInside && { hidden: kept === undefined ? (edge.hidden ?? null) : kept }),
    ...(start.mark && { source: start.mark }),
    ...(end.mark && { target: end.mark }),
  };
  const next = patched(edge, {
    ...start.fields,
    ...end.fields,
    ...(isInside && { hidden: true, ...(edge.selected && { selected: false }) }),
    ...(!isInside && kept !== undefined && { hidden: kept ?? undefined }),
  });
  const isNeeded = isInside || start.mark !== undefined || end.mark !== undefined;
  const settled = withEdgeMark(next, isNeeded ? own : undefined, mark?.bare === true);
  return [isSameEdge(edge, settled) ? edge : settled];
}

/** The fields that put one end of an edge on a node, and what to remember. */
function placeEnd(side: Side, { id, handle }: End, shown: string) {
  const name = `${side}Handle`;
  if (shown === id) return { fields: { [side]: id, [name]: handle } };
  return {
    // The collapsed node does not have the handle, so the edge goes to its first one.
    fields: { [side]: shown, [name]: handle && null },
    mark: { id, ...(handle !== undefined && { handle }), shown } satisfies EndMark,
  };
}

const watched = ['source', 'target', 'sourceHandle', 'targetHandle', 'hidden', 'selected'] as const;

const isSameEdge = (before: Edge, after: Edge): boolean =>
  watched.every((field) => before[field] === after[field]) &&
  JSON.stringify(edgeMark(before)) === JSON.stringify(edgeMark(after));
