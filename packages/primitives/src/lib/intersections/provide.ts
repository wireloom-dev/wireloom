import type { Provider } from '@angular/core';
import { NodeIntersections } from '../contracts';
import { DefaultNodeIntersections } from './default-node-intersections';

/** Overlaps of nodes, for the scope of a flow. */
export function provideIntersections(): Provider[] {
  return [{ provide: NodeIntersections, useClass: DefaultNodeIntersections }];
}
