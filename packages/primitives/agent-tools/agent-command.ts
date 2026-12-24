import type { FlowCommand, MaybePromise } from '@wireloom/primitives';

/**
 * What a command does instead when an agent calls it. A command of the library that returns nothing, because
 * nobody who presses a key reads a result, tells an agent here what it has done and what it left alone.
 */
export const forAgent: unique symbol = Symbol('forAgent');

/** A command as {@link describeCommand} hands it on. */
export interface AgentCommand extends FlowCommand {
  readonly [forAgent]?: (input: unknown) => MaybePromise<unknown>;
}
