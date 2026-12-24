import { flowToolNamePattern } from '@wireloom/kernel';
import type { FlowCommand, FlowTool, ToolMetadata } from '@wireloom/primitives';
import type { AgentToolOptions } from './agent-tool-options';
import { toolName } from './tool-metadata';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** A tool and the command it runs. */
export interface CatalogueEntry {
  readonly tool: FlowTool;
  readonly command: FlowCommand;
}

/** The tools the application exposes, whether they can run now or not. */
export interface Catalogue {
  /** By the name of the tool. */
  readonly entries: ReadonlyMap<string, CatalogueEntry>;
  /** What the application should know, as the code and the message of a report. Development only. */
  readonly problems: readonly (readonly [code: string, message: string])[];
}

/** What an agent sees of a command. */
function describe(name: string, { id, title }: FlowCommand, tool: ToolMetadata): FlowTool {
  const shownTitle = tool.title ?? title;
  return {
    name,
    command: id,
    ...(shownTitle !== undefined && { title: shownTitle }),
    description: tool.description,
    inputSchema: tool.inputSchema,
    ...(tool.outputSchema && { outputSchema: tool.outputSchema }),
    readOnly: tool.readOnly === true,
    // A function decides by the input. A protocol has only one hint for all calls.
    consequential: tool.consequential === true,
    untrustedContent: tool.untrustedContent === true,
  };
}

/**
 * Makes the catalogue.
 *
 * @param commands - every command of the flow
 * @param options - which of them an agent may call, and what is put before their names
 */
export function buildCatalogue(commands: readonly FlowCommand[], { expose, prefix = '' }: AgentToolOptions): Catalogue {
  const exposed = expose && new Set(expose);
  const entries = new Map<string, CatalogueEntry>();
  const problems: [string, string][] = [];
  for (const command of commands) {
    const { id, tool } = command;
    if (exposed && !exposed.delete(id)) continue;
    if (!tool) {
      if (ngDevMode && exposed) {
        problems.push([
          'invalid-tool',
          `The command "${id}" is exposed to agents and does not describe itself: it has no usable \`tool\`.`,
        ]);
      }
      continue;
    }
    const name = prefix + toolName(id);
    const other = entries.get(name);
    if (!other && flowToolNamePattern.test(name)) {
      entries.set(name, { tool: describe(name, command, tool), command });
    } else if (ngDevMode) {
      problems.push(
        other
          ? [
              'duplicate-tool',
              `The commands "${other.command.id}" and "${id}" have one tool name, "${name}". Only the first is offered to agents.`,
            ]
          : [
              'invalid-tool',
              `The command "${id}" is not offered to agents: the name "${name}" has more than 64 characters, or others than letters, digits, "_" and "-".`,
            ],
      );
    }
  }
  if (ngDevMode) {
    for (const id of exposed ?? []) {
      problems.push(['unknown-command', `Agents are offered the command "${id}", and there is none with that id.`]);
    }
  }
  return { entries, problems };
}
