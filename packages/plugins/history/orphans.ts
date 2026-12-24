import { removeChange, type NodeChange, type Transaction, type TransactionChanges } from '@wireloom/kernel';
import type { EdgesState, NodesState } from '@wireloom/primitives';

const idsOf = (changes: readonly { id: string; type: string }[], type: NodeChange['type']): string[] =>
  changes.flatMap((change) => (change.type === type ? [change.id] : []));

/**
 * What is left without the element it hangs on when a step is taken back while others work on the same diagram:
 *
 * - what others have connected to a node the step had added, or put into it;
 * - what came back, an edge or a child, while its node or its parent was deleted by somebody else.
 *
 * It goes as well, in the same transaction, so that a redo brings it back.
 *
 * @param applied - what was done to take the step back
 * @param nodes - the nodes after that
 * @param edges - the edges after that
 */
export function orphans(
  applied: readonly Transaction[],
  nodes: NodesState,
  edges: EdgesState,
): Partial<TransactionChanges> {
  const nodeChanges = applied.flatMap((transaction) => transaction.nodeChanges);
  const edgeChanges = applied.flatMap((transaction) => transaction.edgeChanges);
  const isGone = (id: string): boolean => nodes.node(id) === undefined;
  const cameBack = idsOf(nodeChanges, 'add');
  const edgesBack = new Set(idsOf(edgeChanges, 'add'));

  /** The nodes that are gone or have to go. */
  const lost = new Set(idsOf(nodeChanges, 'remove').filter(isGone));
  for (const id of cameBack) {
    const parentId = nodes.node(id)?.parentId;
    if (parentId !== undefined && isGone(parentId)) lost.add(id);
  }
  if (lost.size + edgesBack.size === 0) return {};
  // Once more for each level of children. A node that is gone has no children for `nodes.children()`.
  for (let before = 0; before < lost.size;) {
    before = lost.size;
    for (const { id, parentId } of nodes.list()) if (parentId !== undefined && lost.has(parentId)) lost.add(id);
  }
  const loose = edges
    .list()
    .filter(({ id, source, target }) =>
      [source, target].some((end) => lost.has(end) || (edgesBack.has(id) && isGone(end))),
    );
  return {
    nodeChanges: [...lost].filter((id) => !isGone(id)).map((id) => removeChange(id)),
    edgeChanges: loose.map(({ id }) => removeChange(id)),
  };
}
