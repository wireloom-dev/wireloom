import type { Signal } from '@angular/core';
import type {
  FlowCommand,
  FlowCommandArgs,
  FlowCommandId,
  FlowCommandResult,
  FlowCommandRunner,
  MaybePromise,
  Unregister,
} from '../types';

/**
 * The named actions of a flow.
 *
 * - **Invariant.** One command per id; the one registered last wins. A command runs in the
 *   injection context of the flow.
 * - **Updates.** `list` changes when a command is added or removed, `canExecute` when what it reads
 *   changes.
 * - **Server.** Commands can be run; the ones that need layout answer that they cannot.
 */
export abstract class FlowCommands implements FlowCommandRunner {
  /** Every command, in the order of registration. A built-in one has `tool` only with `withAgentTools()`. */
  abstract readonly list: Signal<readonly FlowCommand[]>;

  /** {@inheritDoc FlowCommandRunner.execute} */
  abstract execute<Id extends FlowCommandId>(
    id: Id,
    ...args: FlowCommandArgs<Id>
  ): MaybePromise<FlowCommandResult<Id> | undefined>;

  /** {@inheritDoc FlowCommandRunner.canExecute} */
  abstract canExecute(id: FlowCommandId): Signal<boolean>;

  /**
   * Adds a command while the flow runs. `withCommands()` does it for all flows of an injector.
   *
   * @param command - the command
   */
  abstract register(command: FlowCommand): Unregister;
}
