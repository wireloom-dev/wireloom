import { inject } from '@angular/core';
import { expandParents, nodeToRect, type DimensionChange, type InternalNode, type NodeChange } from '@wireloom/kernel';
import { FlowOptions, NodesState } from '../../contracts';
import type { ChangeInterceptor } from '../../types';

/** The browser found out a size. A resize also sets `width` and `height`, and upstream expands nothing for it. */
const isMeasurement = (change: NodeChange): change is DimensionChange & Required<Pick<DimensionChange, 'dimensions'>> =>
  change.type === 'dimensions' && !!change.dimensions && !change.setAttributes && change.resizing === undefined;

/**
 * Grows the parents of measured nodes with `expandParent`, in the transaction that brings the size, as
 * upstream's `updateNodeInternals`. A drag brings its own expansion.
 */
export const expandMeasuredParents: ChangeInterceptor = (changes, next, { origin }) => {
  // What is undone, redone or comes from another user was expanded when it happened.
  const measured = origin === 'history' || origin === 'remote' ? [] : changes.nodeChanges.filter(isMeasurement);
  if (measured.length === 0) {
    next(changes);
    return;
  }
  const nodes = inject(NodesState);
  const nodeOrigin = inject(FlowOptions).get('nodeOrigin')();
  // Only the parents and their children: a small node in a large graph must not cost the graph.
  const family = new Map<string, InternalNode>();
  const add = (id: string): void => {
    const node = nodes.internalNode(id);
    if (node) family.set(id, node);
  };
  const children = measured.flatMap(({ id, dimensions }) => {
    // First the node as it is: most have no parent, and an internal node is made for each question.
    const { expandParent, parentId } = nodes.node(id) ?? {};
    const node = expandParent && parentId ? nodes.internalNode(id) : undefined;
    if (!node || !parentId) return [];
    if (!family.has(parentId)) for (const member of [parentId, ...nodes.children(parentId)]) add(member);
    return [{ id, parentId, rect: nodeToRect({ ...node, measured: dimensions }, nodeOrigin) }];
  });
  const grown = expandParents(children, family, nodeOrigin);
  next(grown.length > 0 ? { ...changes, nodeChanges: [...changes.nodeChanges, ...grown] } : changes);
};
