import { signal, type Signal } from '@angular/core';
import { FlowCommands } from '../../contracts';
import type { FlowCommand, FlowCommandId, FlowCommandResult, Unregister } from '../../types';
import { noop } from '../../utils/noop';
import { notImplemented } from '../../utils/not-implemented';

const unavailable = signal(false).asReadonly();

/** Stub of WP-107: a flow without commands. */
export class DefaultFlowCommands extends FlowCommands {
  override readonly list = signal<readonly FlowCommand[]>([]).asReadonly();

  override execute<Id extends FlowCommandId>(): FlowCommandResult<Id> | undefined {
    return notImplemented('WP-107');
  }
  override canExecute(): Signal<boolean> {
    return unavailable;
  }
  override register(): Unregister {
    return noop;
  }
}
