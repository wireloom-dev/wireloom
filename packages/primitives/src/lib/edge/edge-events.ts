import { DestroyRef, inject } from '@angular/core';
import { EdgesState, FlowEvents, InputPipeline } from '../contracts';
import type { TargetEventType } from '../types';

const outputs = [
  ['click', 'edgeClick'],
  ['double-click', 'edgeDoubleClick'],
  ['context-menu', 'edgeContextMenu'],
  ['enter', 'edgeMouseEnter'],
  ['move', 'edgeMouseMove'],
  ['leave', 'edgeMouseLeave'],
] as const satisfies readonly (readonly [TargetEventType, string])[];

/** The outputs about edges, from what the input pipeline reports. It ends with the flow. */
export function startEdgeEvents(): void {
  const input = inject(InputPipeline);
  const events = inject(FlowEvents);
  const edges = inject(EdgesState);
  const destroyRef = inject(DestroyRef);
  for (const [type, output] of outputs) {
    destroyRef.onDestroy(
      input.onTarget('edge', type, ({ part, event }) => {
        // The pipeline reports parts of the kind it was asked for. An edge that is gone has no event.
        const edge = part.kind === 'edge' ? edges.edge(part.id) : undefined;
        if (edge) events.emit(output, { event, edge });
      }),
    );
  }
}
