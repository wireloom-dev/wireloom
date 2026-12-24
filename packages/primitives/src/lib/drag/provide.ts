import type { Provider } from '@angular/core';
import { FLOW_GESTURES } from '../tokens';
import { provideBuiltIn } from '../utils/extensions';
import { DragFlow } from './drag-flow';
import { Drags, NodeDrag, SelectionDrag } from './gestures';

/** The gestures `node-drag` and `selection-drag`, for the scope of a flow. */
export function provideDrag(): Provider[] {
  return [
    DragFlow,
    Drags,
    ...[NodeDrag, SelectionDrag].flatMap((gesture) => provideBuiltIn(FLOW_GESTURES, () => gesture)),
  ];
}
