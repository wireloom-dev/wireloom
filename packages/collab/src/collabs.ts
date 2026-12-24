import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { FlowCommands } from '@wireloom/primitives';
import type { FlowCollab } from './flow-collab';

/** The collaboration of each flow, so that `injectCollab()` finds it from wherever `injectFlow()` finds the flow. */
@Injectable({ providedIn: 'root' })
export class Collabs {
  private readonly byFlow = new WeakMap<FlowCommands, WritableSignal<FlowCollab | undefined>>();

  /**
   * The collaboration of a flow, `undefined` while it has none.
   *
   * @param flow - the commands of the flow, which stand for it
   */
  of(flow: FlowCommands): WritableSignal<FlowCollab | undefined> {
    let found = this.byFlow.get(flow);
    if (!found) {
      found = signal<FlowCollab | undefined>(undefined);
      this.byFlow.set(flow, found);
    }
    return found;
  }
}
