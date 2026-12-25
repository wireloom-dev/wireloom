import type { NodesState } from '../contracts';

/**
 * The nodes that the drag of a flow moves along with another one: not the one under the pointer. With
 * `onlyRenderVisibleElements` they have an element only in view, where a dragged node has one everywhere.
 *
 * Not a signal: the drag writes it before its first step and before its end, and both change every node of it.
 */
export const carriedNodes = new WeakMap<NodesState, ReadonlySet<string>>();
