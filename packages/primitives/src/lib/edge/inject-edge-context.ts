import { inject } from '@angular/core';
import type { Edge } from '@wireloom/kernel';
import { EDGE_CONTEXT } from '../tokens';
import type { EdgeContext } from '../types';

/**
 * The edge the caller is inside, one signal per property.
 *
 * @throws when there is no edge around the caller
 */
export function injectEdgeContext<EdgeType extends Edge = Edge>(): EdgeContext<EdgeType> {
  return inject(EDGE_CONTEXT) as unknown as EdgeContext<EdgeType>;
}
