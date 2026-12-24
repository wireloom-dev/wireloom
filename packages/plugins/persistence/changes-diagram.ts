import type { CommittedTransaction } from '@wireloom/kernel';

/** What a node or an edge has only while somebody handles it, and the size the browser has found out. */
const passing: ReadonlySet<string> = new Set(['selected', 'dragging', 'resizing', 'measured']);

/**
 * Whether a transaction changes something that is worth saving: not the selection, and not the sizes the browser has
 * found out, which it finds out again.
 *
 * @param transaction - a committed transaction
 */
export function changesDiagram({
  meta,
  nodeChanges,
  edgeChanges,
  nodeOrder,
  edgeOrder,
}: CommittedTransaction): boolean {
  if (meta.label === 'measure') return false;
  if (nodeOrder ?? edgeOrder) return true;
  return [...nodeChanges, ...edgeChanges].some((change) => {
    if (change.type === 'select') return false;
    if (change.type === 'position') return change.position !== undefined;
    if (change.type === 'dimensions') return Boolean(change.setAttributes);
    if (change.type !== 'update') return true;
    return [...Object.keys(change.item), ...(change.unset ?? [])].some((field) => !passing.has(field));
  });
}
