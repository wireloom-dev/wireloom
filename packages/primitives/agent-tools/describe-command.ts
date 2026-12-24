import type { FlowCommand, FlowDiagnostics } from '@wireloom/primitives';
import { forAgent, type AgentCommand } from './agent-command';
import { builtInTools } from './built-in-tools';
import { graphCommands } from './graph-commands';
import { selectForAgent } from './select-for-agent';
import { toolProblem } from './tool-metadata';

declare const ngDevMode: unknown;

const titleOf = ({ title }: FlowCommand): { readonly title?: string } => (title === undefined ? {} : { title });

/**
 * A command as an agent may see it. One of the library gets its texts from the table here. One of the
 * application brings its own; when they are wrong it goes without: people keep it, an agent never sees it.
 *
 * @param command - as it was registered
 * @param builtIn - whether the library registered it
 * @param diagnostics - hears of wrong metadata in development
 */
export function describeCommand(command: FlowCommand, builtIn: boolean, diagnostics: FlowDiagnostics): FlowCommand {
  if (builtIn) {
    const tool = builtInTools.get(command.id);
    if (!tool) return command;
    const described: AgentCommand = { ...command, tool: { ...titleOf(command), ...tool } };
    if (command.id !== 'selection.set') return described;
    const answering: AgentCommand = { ...described, [forAgent]: selectForAgent };
    return answering;
  }
  // Those of this entry point are checked by a test, not again for each flow.
  const problem = graphCommands.includes(command) ? undefined : toolProblem(command);
  if (!problem) return command;
  if (ngDevMode) {
    diagnostics.report('invalid-tool', `The command "${command.id}" is not offered to agents: ${problem}.`);
  }
  // Calls instead of a spread: a command may be an instance of a class, with its functions on the prototype.
  return {
    id: command.id,
    ...titleOf(command),
    canExecute: () => command.canExecute?.() !== false,
    execute: (input) => command.execute(input),
  };
}
