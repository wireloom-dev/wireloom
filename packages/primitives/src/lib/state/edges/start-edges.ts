import { EdgesState } from '../../contracts';
import { resetWithFlow } from '../../utils/reset-with-flow';
import { DefaultEdgesState } from './default-edges-state';

/** Runs when a flow starts. Under a provider the next flow finds no edges of this one. */
export function startEdges(): void {
  resetWithFlow(EdgesState, DefaultEdgesState);
}
