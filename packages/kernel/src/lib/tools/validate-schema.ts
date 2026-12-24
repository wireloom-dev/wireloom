import type { FlowToolIssue } from '../model/index.js';
import { readSchema } from './read-schema.js';

/**
 * Checks that a schema uses only the subset of JSON Schema that `validateInput` checks. Call it when
 * a command is registered, and report what it returns.
 *
 * Besides the keywords of `JsonSchema`, two combinations are refused: `oneOf` beside `anyOf`, and a
 * `default` inside either of them. A `default` must satisfy the schema it belongs to.
 *
 * @param schema - the schema of a tool; anything else is refused too
 * @returns what is wrong, each with a JSON Pointer into the schema and a message that names the keyword;
 *   empty when the schema is supported
 * @example
 * ```ts
 * validateSchema({ type: 'string', pattern: '^a' });
 * // [{ path: '/pattern', message: 'The keyword "pattern" is not supported.' }]
 * ```
 */
export function validateSchema(schema: unknown): readonly FlowToolIssue[] {
  try {
    return readSchema(schema).issues;
  } catch {
    // A getter or a proxy that throws.
    return [{ path: '', message: 'The schema could not be read.' }];
  }
}
