import { inject } from '@angular/core';
import type { Edge } from '@wireloom/kernel';
import { EDGE_CONTEXT } from '../tokens';
import type { EdgeContext } from '../types';

/**
 * The edge the caller is inside, one signal per property. A signal changes only when its property
 * does, so a view that reads `data` does not run again while the edge moves.
 *
 * It works in a component and in a template of an edge type, and in every directive inside `wlEdge` or `wlEdgeView`.
 *
 * @throws when there is no edge around the caller
 *
 * @example
 * ```ts
 * readonly edge = injectEdgeContext<LinkEdge>();
 * readonly title = computed(() => this.edge.data()?.title);
 * ```
 */
export function injectEdgeContext<EdgeType extends Edge = Edge>(): EdgeContext<EdgeType> {
  // A flow inside an edge says `null`: its parts are not in that edge.
  const context = inject(EDGE_CONTEXT, { optional: true });
  if (!context) throw new Error('injectEdgeContext() must be used inside an edge.');
  return context as unknown as EdgeContext<EdgeType>;
}
