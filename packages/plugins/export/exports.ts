import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { FlowCommands } from '@wireloom/primitives';
import type { FlowExport } from './flow-export';

/** The export of each flow, so that `injectExport()` finds it from wherever `injectFlow()` finds the flow. */
@Injectable({ providedIn: 'root' })
export class Exports {
  private readonly byFlow = new WeakMap<FlowCommands, WritableSignal<FlowExport | undefined>>();

  /**
   * The export of a flow, `undefined` while it has none.
   *
   * @param flow - the commands of the flow, which stand for it
   */
  of(flow: FlowCommands): WritableSignal<FlowExport | undefined> {
    let found = this.byFlow.get(flow);
    if (!found) {
      found = signal<FlowExport | undefined>(undefined);
      this.byFlow.set(flow, found);
    }
    return found;
  }
}
