/*
 * Questions about the parent chain, answered from an index instead of a scan of the node list.
 * `indexRootParents` follows xyflow packages/system/src/utils/store.ts (`resolveSubflowsForNode`,
 * `updateChildNode`) at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */

/** The ids of the children of every node that has some. The sets are never changed, only replaced. */
export type ChildIndex = ReadonlyMap<string, ReadonlySet<string>>;

/** The part of a node that places it in the hierarchy. */
export type HierarchyNode = Readonly<{ id: string; parentId?: string | undefined }>;

/**
 * The children of every parent, in the order of the list.
 *
 * @param nodes - the nodes; a child may come before its parent
 * @returns a new index, to be kept up to date with {@link updateChildIndex}
 */
export function indexChildren(nodes: Iterable<HierarchyNode>): Map<string, ReadonlySet<string>> {
  const index = new Map<string, ReadonlySet<string>>();
  updateChildIndex(index, nodes);
  return index;
}

/**
 * Adds and removes nodes in a child index, in place. Only the sets of the parents involved are
 * replaced, so an unchanged set means unchanged children. A re-parented node is removed as it was and
 * added as it is. A new child comes after its siblings.
 *
 * @param index - the index to update
 * @param added - the nodes to add
 * @param removed - the nodes to remove, with the parent they had; they go before anything is added
 */
export function updateChildIndex(
  index: Map<string, ReadonlySet<string>>,
  added: Iterable<HierarchyNode>,
  removed: Iterable<HierarchyNode> = [],
): void {
  // The sets this call made. They are copied once and may then be written to.
  const own = new Map<string, Set<string>>();
  const ownSet = (parentId: string): Set<string> => {
    let children = own.get(parentId);
    if (!children) {
      children = new Set(index.get(parentId));
      own.set(parentId, children);
      index.set(parentId, children);
    }
    return children;
  };
  for (const { id, parentId } of removed) {
    if (!parentId || !index.get(parentId)?.has(id)) continue;
    const children = ownSet(parentId);
    children.delete(id);
    if (children.size === 0) {
      own.delete(parentId);
      index.delete(parentId);
    }
  }
  for (const { id, parentId } of added) {
    if (parentId && !index.get(parentId)?.has(id)) ownSet(parentId).add(id);
  }
}

/** The ids of the children of a node. */
export function getChildIds(parentId: string, index: ChildIndex): string[] {
  return [...(index.get(parentId) ?? [])];
}

/** The ids of every descendant of a node, nearest generation first. It ends when parents form a cycle. */
export function getDescendantIds(id: string, index: ChildIndex): string[] {
  const seen = new Set([id]);
  // A set yields what is added to it during the loop.
  for (const parentId of seen) {
    for (const childId of index.get(parentId) ?? []) seen.add(childId);
  }
  seen.delete(id);
  return [...seen];
}

/**
 * The ids of every ancestor of a node, nearest first. A parent that is not in the lookup is not an
 * ancestor. It ends when parents form a cycle.
 */
export function getAncestorIds(id: string, lookup: ReadonlyMap<string, HierarchyNode>): string[] {
  const seen = new Set([id]);
  let parentId = lookup.get(id)?.parentId;
  while (parentId && lookup.has(parentId) && !seen.has(parentId)) {
    seen.add(parentId);
    parentId = lookup.get(parentId)?.parentId;
  }
  seen.delete(id);
  return [...seen];
}

/** How many ancestors a node has: 0 for a root. */
export function getNodeDepth(id: string, lookup: ReadonlyMap<string, HierarchyNode>): number {
  return getAncestorIds(id, lookup).length;
}

/** Whether any ancestor of a node is selected. */
export function isAncestorSelected(
  id: string,
  lookup: ReadonlyMap<string, HierarchyNode & Readonly<{ selected?: boolean | undefined }>>,
): boolean {
  return getAncestorIds(id, lookup).some((ancestorId) => lookup.get(ancestorId)?.selected);
}

/**
 * The number by which `auto` z-index mode steps each root parent apart, by node id: the
 * `rootParentIndex` option of `resolveNodeGeometry`. It depends on the ids, the parents and the order
 * of the nodes only, and it is not needed in the other modes.
 *
 * Numbers start at 1 and follow the first child of each root parent. As upstream, a further child of
 * an earlier root parent sets the count back, so two root parents can share a number.
 *
 * @param nodes - all nodes in their order
 */
export function indexRootParents(nodes: Iterable<HierarchyNode>): Map<string, number> {
  const indexes = new Map<string, number>();
  const processed = new Map<string, HierarchyNode>();
  const waiting = new Map<string, HierarchyNode[]>();
  let count = 0;
  for (const next of nodes) {
    // A stack instead of recursion: a long chain in reverse order must not overflow.
    const stack = [next];
    for (let node = stack.pop(); node; node = stack.pop()) {
      const { id, parentId } = node;
      if (parentId) {
        const parent = processed.get(parentId);
        if (!parent) {
          const siblings = waiting.get(parentId);
          if (siblings) siblings.push(node);
          else waiting.set(parentId, [node]);
          continue;
        }
        if (!parent.parentId) {
          count = indexes.get(parentId) ?? count + 1;
          indexes.set(parentId, count);
        }
      }
      processed.set(id, node);
      // Any order will do: all of them are below the same root parent.
      for (const child of waiting.get(id) ?? []) stack.push(child);
      waiting.delete(id);
    }
  }
  return indexes;
}
