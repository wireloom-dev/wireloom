import type { Provider } from '@angular/core';
import { EdgesState } from '../../contracts';
import { DefaultEdgesState } from './default-edges-state';

/** The edges, for the scope of a flow. */
export function provideEdges(): Provider[] {
  return [{ provide: EdgesState, useClass: DefaultEdgesState }];
}
