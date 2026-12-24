import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { FlowToolRefusal } from '@wireloom/kernel';
import type { FlowCommands } from '@wireloom/primitives';
import { noRun, type RunState } from './run-state';

/** What every caller of `injectAgUi()` in a flow has in common. */
export interface FlowRun {
  readonly state: WritableSignal<RunState>;
  readonly refused: WritableSignal<FlowToolRefusal | undefined>;
}

/** The run of each flow, so that a node finds what the panel beside the flow is told. */
@Injectable({ providedIn: 'root' })
export class Runs {
  private readonly byFlow = new WeakMap<FlowCommands, FlowRun>();

  /**
   * The run of a flow.
   *
   * @param flow - the commands of the flow, which stand for it
   */
  of(flow: FlowCommands): FlowRun {
    let run = this.byFlow.get(flow);
    if (!run) {
      run = { state: signal(noRun), refused: signal<FlowToolRefusal | undefined>(undefined) };
      this.byFlow.set(flow, run);
    }
    return run;
  }
}
