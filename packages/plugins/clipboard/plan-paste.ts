import {
  getEdgeId,
  getNodeDimensions,
  getUnionOfRects,
  type Edge,
  type Node,
  type NodeOrigin,
  type XYPosition,
} from '@wireloom/kernel';
import type { IdFactory } from '@wireloom/primitives';
import type { ClipboardContent } from './flow-clipboard';
import { without } from './without';

/** What a paste has to know of the flow it goes to. */
export interface PasteTarget {
  /** Whether a node or an edge has an id. */
  readonly has: (kind: 'node' | 'edge', id: string) => boolean;
  /** How many nodes there are. */
  readonly nodeCount: number;
  /** The function of the application that makes ids. */
  readonly idFactory: IdFactory | null;
  /** Where the parent of a copy is that shall stay with it. `undefined` when the copy goes to the top level. */
  readonly parentAt: (parentId: string) => Readonly<XYPosition> | undefined;
}

/** The middle of the nodes that are not inside of another one. */
export function centerOf({ nodes }: ClipboardContent, nodeOrigin: NodeOrigin): XYPosition {
  const ids = new Set(nodes.map(({ id }) => id));
  const rect = getUnionOfRects(
    nodes
      .filter(({ parentId }) => parentId === undefined || !ids.has(parentId))
      .map((node) => {
        const { width, height } = getNodeDimensions(node);
        const [x, y] = node.origin ?? nodeOrigin;
        return { x: node.position.x - width * x, y: node.position.y - height * y, width, height };
      }),
  );
  return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : { x: 0, y: 0 };
}

/** The nodes with each parent before its children. One that is its own ancestor comes before its parent. */
function parentsFirst(nodes: ReadonlyMap<string, Node>): Set<Node> {
  const ordered = new Set<Node>();
  for (const node of nodes.values()) {
    const line = new Set<Node>();
    let next: Node | undefined = node;
    while (next && !line.has(next) && !ordered.has(next)) {
      line.add(next);
      next = next.parentId === undefined ? undefined : nodes.get(next.parentId);
    }
    for (const member of [...line].reverse()) ordered.add(member);
  }
  return ordered;
}

/** Makes ids nobody has, of the flow or of the paste. */
function idMaker(kind: 'node' | 'edge', { has, idFactory }: PasteTarget) {
  const made = new Set<string>();
  const isFree = (id: string): boolean => id !== '' && !made.has(id) && !has(kind, id);
  const keep = (id: string): string => {
    made.add(id);
    return id;
  };
  /** The number to try next, for each text that got one. */
  const numbers = new Map<string, number>();
  return (element: object, otherwise: string, first: number): string => {
    const base = idFactory ? idFactory(kind, element) : otherwise;
    if ((idFactory ?? first <= 1) && isFree(base)) return keep(base);
    let number = numbers.get(base) ?? (idFactory ? 2 : Math.max(first, 2));
    while (!isFree(`${base}-${String(number)}`)) number += 1;
    numbers.set(base, number + 1);
    return keep(`${base}-${String(number)}`);
  };
}

/**
 * The nodes and edges to add: with new ids, moved, parents first. What refers to something that is not there is cut
 * off: a node without its parent goes to the top level, an edge without one of its nodes is left out.
 *
 * @param content - what to paste
 * @param delta - how far it moves
 * @param target - the flow
 */
export function planPaste(
  content: ClipboardContent,
  delta: Readonly<XYPosition>,
  target: PasteTarget,
): { readonly nodes: Node[]; readonly edges: Edge[] } {
  const nodeId = idMaker('node', target);
  const edgeId = idMaker('edge', target);
  const byId = new Map<string, Node>();
  for (const node of content.nodes) if (!byId.has(node.id)) byId.set(node.id, node);

  const ids = new Map<string, string>();
  const nodes = Array.from(parentsFirst(byId), (original): Node => {
    const { parentId, extent, expandParent, position } = original;
    const newParent = parentId === undefined ? undefined : ids.get(parentId);
    const outer = parentId === undefined || newParent !== undefined ? undefined : target.parentAt(parentId);
    const parent = newParent ?? (outer && parentId);
    const node = {
      // The new one is measured where it comes to be.
      ...without(original, 'id', 'measured', 'parentId', 'extent', 'expandParent'),
      position: newParent
        ? position
        : { x: position.x + delta.x - (outer?.x ?? 0), y: position.y + delta.y - (outer?.y ?? 0) },
      ...(parent !== undefined && { parentId: parent, ...(expandParent !== undefined && { expandParent }) }),
      ...(extent !== undefined && (parent !== undefined || extent !== 'parent') && { extent }),
    };
    const id = nodeId(node, 'node', Math.max(2, target.nodeCount + 1));
    ids.set(original.id, id);
    return { ...node, id };
  });

  const edges = content.edges.flatMap((original): Edge[] => {
    const [source, target] = [ids.get(original.source), ids.get(original.target)];
    if (source === undefined || target === undefined) return [];
    const edge = { ...without(original, 'id'), source, target };
    const { sourceHandle = null, targetHandle = null } = original;
    return [{ ...edge, id: edgeId(edge, getEdgeId({ source, target, sourceHandle, targetHandle }), 1) }];
  });
  return { nodes, edges };
}
