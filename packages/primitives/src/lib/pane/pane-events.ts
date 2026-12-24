import { DestroyRef, ElementRef, inject, untracked } from '@angular/core';
import { ElementRegistry, FlowEvents, FlowOptions, InputPipeline } from '../contracts';
import type { FlowOutputName, TargetEventType } from '../types';
import { injectPaneState } from './pane-state';

const outputs = [
  ['click', 'paneClick'],
  ['context-menu', 'paneContextMenu'],
  ['enter', 'paneMouseEnter'],
  ['move', 'paneMouseMove'],
  ['leave', 'paneMouseLeave'],
] as const satisfies readonly (readonly [TargetEventType, FlowOutputName])[];

/** Tells the application what the pointer does to the pane. Runs when a flow starts, in its injection context. */
export function startPaneEvents(): void {
  const input = inject(InputPipeline);
  const events = inject(FlowEvents);
  const elements = inject(ElementRegistry);
  const root = inject<ElementRef<Element>>(ElementRef).nativeElement;
  const elementsSelectable = inject(FlowOptions).get('elementsSelectable');
  const { selecting } = injectPaneState();
  const destroyRef = inject(DestroyRef);
  for (const [type, output] of outputs) {
    destroyRef.onDestroy(
      input.onTarget('pane', type, ({ event }) => {
        if (type === 'enter' || type === 'move') {
          // Upstream does not tell of the pointer while a selection can be drawn.
          if (untracked(() => elementsSelectable() && selecting())) return;
        } else if (type !== 'leave' && event.target && elements.resolve([event.target], root).part.kind !== 'pane') {
          // Something of the application in the viewport, such as the content of a portal, is not the pane itself.
          return;
        }
        events.emit(output, event);
      }),
    );
  }
}
