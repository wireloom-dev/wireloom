import type { Provider } from '@angular/core';
import { FLOW_GESTURES } from '../tokens';
import { provideBuiltIns } from '../utils/extensions';
import { DragFlow } from './drag-flow';
import { Drags, NodeDrag, SelectionDrag } from './gestures';

/** The gestures `node-drag` and `selection-drag`, for the scope of a flow. */
export function provideDrag(): Provider[] {
  return [DragFlow, Drags, ...provideBuiltIns(FLOW_GESTURES, NodeDrag, SelectionDrag)];
}
