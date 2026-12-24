import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { FlowCommands } from '@wireloom/primitives';
import type { FlowPersistence } from './flow-persistence';

/** The persistence of each flow, so that `injectPersistence()` finds it from wherever `injectFlow()` finds the flow. */
@Injectable({ providedIn: 'root' })
export class Persistences {
  private readonly byFlow = new WeakMap<FlowCommands, WritableSignal<FlowPersistence | undefined>>();

  /**
   * The persistence of a flow, `undefined` while it has none.
   *
   * @param flow - the commands of the flow, which stand for it
   */
  of(flow: FlowCommands): WritableSignal<FlowPersistence | undefined> {
    let found = this.byFlow.get(flow);
    if (!found) {
      found = signal<FlowPersistence | undefined>(undefined);
      this.byFlow.set(flow, found);
    }
    return found;
  }
}
