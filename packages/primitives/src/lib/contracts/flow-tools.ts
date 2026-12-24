import type { Signal } from '@angular/core';
import type { FlowToolResult } from '@wireloom/kernel';
import type { FlowCommand, FlowTool, FlowToolCallOptions } from '../types';
import type { FlowDiagnostics } from './flow-diagnostics';

/**
 * The door for agents. Every protocol adapter is built on it.
 *
 * - **Invariant.** Without `withAgentTools()` there are no tools and every call is refused. The input
 *   is untrusted: it is checked against the schema before the command sees it. A call never throws
 *   and never rejects. What it writes is one transaction with the origin `agent`.
 * - **Updates.** `tools` follows `canExecute` and the commands that are registered.
 * - **Server.** The same as in the browser, for commands that need no layout.
 */
export abstract class FlowTools {
  /** The tools an agent may call now. */
  abstract readonly tools: Signal<readonly FlowTool[]>;

  /**
   * Calls a tool: checks the input, asks whether the command can run, asks the application when the
   * command is consequential and asks again whether it can run, then runs it.
   *
   * @param name - the name of the tool
   * @param input - what the agent sent
   * @param options - how to end the wait
   * @returns the result as plain data, or a refusal that tells the agent what to do
   */
  abstract call(name: string, input: unknown, options?: FlowToolCallOptions): Promise<FlowToolResult>;
}

/** What `withAgentTools()` brings to a flow. It is not part of an application that does not use it. */
export interface AgentTools {
  /** Makes the tools of a flow, in its injection context. */
  create(): FlowTools;
  /**
   * A command as an agent may see it: with the metadata of the library for a built-in one, without wrong
   * metadata for one of the application.
   *
   * @param command - as it was registered
   * @param builtIn - whether the library registered it
   * @param diagnostics - hears what is wrong with it, in development
   */
  describe(command: FlowCommand, builtIn: boolean, diagnostics: FlowDiagnostics): FlowCommand;
}
