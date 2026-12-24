import {
  fitViewport,
  nodeHasDimensions,
  type FitViewOptions,
  type InternalNode,
  type Viewport,
  type ViewportConstraints,
} from '@wireloom/kernel';
import type { NodesState } from '../../contracts';

/**
 * Where the first `fitView` goes, from the sizes the nodes bring with them. It is a function of signals, so
 * the server renders it, and the browser starts with the same viewport before it has measured anything.
 *
 * @param nodes - the nodes
 * @param constraints - the size of the container and the limits
 * @param options - the options of the first fit
 * @returns the viewport; `null` while the size of a node that has to be shown is not known
 */
export function getFirstFit(
  nodes: NodesState,
  constraints: ViewportConstraints,
  options: FitViewOptions,
): Viewport | null {
  const shown = new Map<string, InternalNode>();
  // An animated fit starts where the flow is, so it must not be there already once the nodes are measured.
  const isKnown = ({ measured, ...node }: InternalNode): boolean =>
    nodeHasDimensions(options.duration ? node : { ...node, measured });
  for (const id of options.nodes?.map((node) => node.id) ?? nodes.ids()) {
    const node = nodes.internalNode(id);
    if (!node || (node.hidden && !options.includeHiddenNodes)) continue;
    if (!node.hidden && !isKnown(node)) return null;
    shown.set(id, node);
  }
  // The hidden ones are out already. With this option the kernel takes a declared size for a measured one.
  return fitViewport(shown, constraints, { ...options, includeHiddenNodes: true });
}
