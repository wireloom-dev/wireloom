import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { FlowCommands } from '@wireloom/primitives';
import type { FlowHistory } from './flow-history';

/** The history of each flow, so that `injectHistory()` finds it from wherever `injectFlow()` finds the flow. */
@Injectable({ providedIn: 'root' })
export class Histories {
  private readonly byFlow = new WeakMap<FlowCommands, WritableSignal<FlowHistory | undefined>>();

  /**
   * The history of a flow, `undefined` while it has none.
   *
   * @param flow - the commands of the flow, which stand for it
   */
  of(flow: FlowCommands): WritableSignal<FlowHistory | undefined> {
    let history = this.byFlow.get(flow);
    if (!history) {
      history = signal<FlowHistory | undefined>(undefined);
      this.byFlow.set(flow, history);
    }
    return history;
  }
}
