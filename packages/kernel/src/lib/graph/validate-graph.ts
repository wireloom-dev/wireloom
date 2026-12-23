import type { EdgeBase, ErrorCode, NodeBase } from '../model/index.js';

/**
 * One finding of {@link validateGraph}.
 *
 * | Code | Kind | Meaning | Ids |
 * |---|---|---|---|
 * | `006` | edge | no source or no target | the edge |
 * | `101` | node, edge | an id is used more than once | the id |
 * | `103` | node | a cycle in the parent chain | the nodes from child to parent, the first one repeated at the end |
 * | `104` | node | the parent does not exist | the child, the parent |
 * | `105` | node | a child is listed before its parent | the child, the parent |
 */
export type GraphIssue = Readonly<{
  code: ErrorCode | '104' | '105';
  /** What the ids belong to. */
  kind: 'node' | 'edge';
  ids: readonly string[];
}>;

/** The elements of a list that comes from a file. An entry that is not an object has nothing to check. */
const objectsOf = <T>(list: readonly T[]): T[] =>
  (list as readonly unknown[]).filter((entry) => typeof entry === 'object' && entry !== null) as T[];

function duplicateIds(elements: readonly { id: string }[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { id } of elements) (seen.has(id) ? duplicates : seen).add(id);
  return duplicates;
}

/** Every cycle once, as the ids from child to parent. */
function parentCycles(parentIds: ReadonlyMap<string, string | undefined>): string[][] {
  const cycles: string[][] = [];
  const visited = new Set<string>();
  for (const start of parentIds.keys()) {
    const path = new Set<string>();
    let id: string | undefined = start;
    while (id && !visited.has(id)) {
      visited.add(id);
      path.add(id);
      id = parentIds.get(id);
    }
    if (id && path.has(id)) {
      const ids = [...path];
      cycles.push(ids.slice(ids.indexOf(id)));
    }
  }
  return cycles;
}

/**
 * Lists what is wrong with a graph, e.g. after loading it from a file. It never throws. It checks ids
 * and references, not the shape of the nodes and edges.
 *
 * A child listed before its parent (`105`) is placed correctly all the same. Older versions of xyflow
 * need the other order.
 *
 * @param nodes - the nodes in their order
 * @param edges - the edges
 * @returns the findings, empty for a sound graph
 */
export function validateGraph(nodes: readonly NodeBase[], edges: readonly EdgeBase[]): GraphIssue[] {
  const nodeList = objectsOf(nodes);
  const edgeList = objectsOf(edges);
  const issues: GraphIssue[] = [];

  for (const id of duplicateIds(nodeList)) issues.push({ code: '101', kind: 'node', ids: [id] });

  const parentIds = new Map<string, string | undefined>();
  for (const { id, parentId } of nodeList) if (!parentIds.has(id)) parentIds.set(id, parentId);
  const cycles = parentCycles(parentIds);
  const inCycle = new Set(cycles.flat());
  const listed = new Set<string>();
  for (const { id, parentId } of nodeList) {
    listed.add(id);
    // No order of the list is right for a cycle, so its nodes are reported as a cycle only.
    if (!parentId || listed.has(parentId) || inCycle.has(id)) continue;
    issues.push({ code: parentIds.has(parentId) ? '105' : '104', kind: 'node', ids: [id, parentId] });
  }
  for (const cycle of cycles) issues.push({ code: '103', kind: 'node', ids: [...cycle, ...cycle.slice(0, 1)] });

  for (const id of duplicateIds(edgeList)) issues.push({ code: '101', kind: 'edge', ids: [id] });
  for (const { id, source, target } of edgeList) {
    if (!source || !target) issues.push({ code: '006', kind: 'edge', ids: [id] });
  }
  return issues;
}
