import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { FlowCommands } from '@wireloom/primitives';
import type { FlowGrouping } from './flow-grouping';

/** The grouping of each flow, so that `injectGrouping()` finds it from wherever `injectFlow()` finds the flow. */
@Injectable({ providedIn: 'root' })
export class Groupings {
  private readonly byFlow = new WeakMap<FlowCommands, WritableSignal<FlowGrouping | undefined>>();

  /**
   * The grouping of a flow, `undefined` while it has none.
   *
   * @param flow - the commands of the flow, which stand for it
   */
  of(flow: FlowCommands): WritableSignal<FlowGrouping | undefined> {
    let grouping = this.byFlow.get(flow);
    if (!grouping) {
      grouping = signal<FlowGrouping | undefined>(undefined);
      this.byFlow.set(flow, grouping);
    }
    return grouping;
  }
}
