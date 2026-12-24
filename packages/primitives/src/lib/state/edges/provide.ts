import type { Provider } from '@angular/core';
import { EdgesState } from '../../contracts';
import { FLOW_BEHAVIORS } from '../../tokens';
import { provideBuiltIn } from '../../utils/extensions';
import { DefaultEdgesState } from './default-edges-state';
import { startEdges } from './start-edges';

/** The edges, for the scope of a flow. */
export function provideEdges(): Provider[] {
  return [{ provide: EdgesState, useClass: DefaultEdgesState }, ...provideBuiltIn(FLOW_BEHAVIORS, () => startEdges)];
}
