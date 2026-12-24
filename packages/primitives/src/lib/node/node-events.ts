import { DestroyRef, inject, untracked } from '@angular/core';
import { FlowEvents, InputPipeline, NodesState } from '../contracts';
import type { FlowOutputName, TargetEventType } from '../types';

const outputs = {
  click: 'nodeClick',
  'double-click': 'nodeDoubleClick',
  'context-menu': 'nodeContextMenu',
  enter: 'nodeMouseEnter',
  move: 'nodeMouseMove',
  leave: 'nodeMouseLeave',
} as const satisfies Record<TargetEventType, FlowOutputName>;

/** Tells the application what the pointer does to a node. Runs when a flow starts, in its injection context. */
export function startNodeEvents(): void {
  const input = inject(InputPipeline);
  const nodes = inject(NodesState);
  const events = inject(FlowEvents);
  const destroyRef = inject(DestroyRef);
  for (const type of Object.keys(outputs) as TargetEventType[]) {
    destroyRef.onDestroy(
      input.onTarget('node', type, ({ part, event }) => {
        const node = part.kind === 'node' ? untracked(() => nodes.node(part.id)) : undefined;
        // The pointer also leaves a node that was just removed. There is nothing left to tell.
        if (node) events.emit(outputs[type], { event, node });
      }),
    );
  }
}
