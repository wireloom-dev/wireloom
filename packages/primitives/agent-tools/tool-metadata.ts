import { flowToolNamePattern, validateSchema, type JsonSchema } from '@wireloom/kernel';
import type { FlowCommand } from '@wireloom/primitives';

/** What is wrong with a schema, or `undefined`. */
function schemaProblem(schema: JsonSchema, name: string): string | undefined {
  const [issue] = validateSchema(schema);
  return issue && `its ${name} is not supported, at "${issue.path}": ${issue.message}`;
}

/** The name of a tool without its prefix. Some agents accept no dots. */
export const toolName = (commandId: string): string => commandId.replaceAll('.', '_');

/**
 * Why a command cannot be a tool, or `undefined` when it can. What an agent sends is checked against
 * the schema, so a schema the validator does not know in full must not get that far.
 *
 * @param command - a command with tool metadata
 */
export function toolProblem({ id, tool }: FlowCommand): string | undefined {
  if (!tool) return undefined;
  if (!flowToolNamePattern.test(toolName(id))) {
    return 'its id has more than 64 characters, or others than letters, digits, "_", "-" and "."';
  }
  if (typeof tool.description !== 'string' || tool.description.trim() === '') return 'it has no description';
  const problem = schemaProblem(tool.inputSchema, 'inputSchema');
  if (problem) return problem.replace(/\.$/, '');
  if (tool.inputSchema.type !== 'object') return 'the type of its inputSchema is not "object"';
  return tool.outputSchema && schemaProblem(tool.outputSchema, 'outputSchema')?.replace(/\.$/, '');
}
