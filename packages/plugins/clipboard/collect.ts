import type { EdgesState, NodesState } from '@wireloom/primitives';
import { clone } from './clone';
import type { ClipboardContent } from './flow-clipboard';
import { without } from './without';

/**
 * The selected nodes with everything inside them and the edges between them, as copies.
 *
 * @param nodes - the nodes of the flow
 * @param edges - its edges
 */
export function collect(nodes: NodesState, edges: EdgesState): ClipboardContent {
  const ids = new Set(nodes.selectedIds());
  // A set also gives what is added while it is read.
  for (const id of ids) for (const child of nodes.children(id)) ids.add(child);
  return clone({
    nodes: nodes
      .list()
      .filter(({ id }) => ids.has(id))
      .map((node) => {
        const { id, parentId, position } = node;
        const measured = nodes.measured(id);
        const parent = parentId !== undefined && !ids.has(parentId) && nodes.geometry(parentId)?.positionAbsolute;
        return {
          // As it is while nobody handles it.
          ...without(node, 'selected', 'dragging', 'resizing'),
          ...(measured && { measured }),
          position: parent ? { x: position.x + parent.x, y: position.y + parent.y } : position,
        };
      }),
    edges: edges
      .list()
      .filter(({ source, target }) => ids.has(source) && ids.has(target))
      .map((edge) => without(edge, 'selected')),
  });
}
