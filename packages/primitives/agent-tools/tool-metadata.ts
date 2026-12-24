import { flowToolNamePattern, type JsonSchema } from '@wireloom/kernel';
import type { FlowCommand } from '@wireloom/primitives';

/** The keywords of `JsonSchema`. The type keeps the list complete. */
const keywords: Readonly<Record<keyof JsonSchema, true>> = {
  type: true,
  title: true,
  description: true,
  default: true,
  enum: true,
  const: true,
  oneOf: true,
  anyOf: true,
  properties: true,
  required: true,
  additionalProperties: true,
  items: true,
  minItems: true,
  maxItems: true,
  minLength: true,
  maxLength: true,
  minimum: true,
  maximum: true,
  exclusiveMinimum: true,
  exclusiveMaximum: true,
};
/** Deeper than any schema a model can use; it also ends a schema that contains itself. */
const maxDepth = 32;

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What is wrong with a schema, or `undefined`. */
function schemaProblem(schema: unknown, path: string, depth = 0): string | undefined {
  if (depth > maxDepth) return `${path} is nested too deeply`;
  if (!isObject(schema)) return `${path} is not a schema`;
  const unknown = Object.keys(schema).find((name) => !Object.hasOwn(keywords, name));
  if (unknown !== undefined) return `${path} has the keyword "${unknown}", which the library does not validate`;

  const { properties, items, additionalProperties, oneOf, anyOf } = schema;
  const parts: [string, unknown][] = [];
  if (properties !== undefined) {
    if (!isObject(properties)) return `${path}.properties is not an object`;
    for (const [name, part] of Object.entries(properties)) parts.push([`${path}.properties.${name}`, part]);
  }
  for (const [name, list] of Object.entries({ oneOf, anyOf })) {
    if (list === undefined) continue;
    if (!Array.isArray(list)) return `${path}.${name} is not a list`;
    list.forEach((part: unknown, index) => parts.push([`${path}.${name}[${index.toString()}]`, part]));
  }
  if (items !== undefined) parts.push([`${path}.items`, items]);
  if (additionalProperties !== undefined && typeof additionalProperties !== 'boolean') {
    parts.push([`${path}.additionalProperties`, additionalProperties]);
  }
  for (const [name, part] of parts) {
    const problem = schemaProblem(part, name, depth + 1);
    if (problem) return problem;
  }
  return undefined;
}

/**
 * Why a command cannot be a tool, or `undefined` when it can. What an agent sends is checked against
 * the schema, so a schema the validator does not know in full must not get that far.
 *
 * @param command - a command with tool metadata
 */
export function toolProblem({ id, tool }: FlowCommand): string | undefined {
  if (!tool) return undefined;
  if (!flowToolNamePattern.test(id.replaceAll('.', '_'))) {
    return 'its id has more than 64 characters, or others than letters, digits, "_", "-" and "."';
  }
  if (typeof tool.description !== 'string' || tool.description.trim() === '') return 'it has no description';
  const problem = schemaProblem(tool.inputSchema, 'inputSchema');
  if (problem) return problem;
  if (tool.inputSchema.type !== 'object') return 'the type of its inputSchema is not "object"';
  return tool.outputSchema && schemaProblem(tool.outputSchema, 'outputSchema');
}
