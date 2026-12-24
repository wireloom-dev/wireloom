/* The door for what an agent sends: nothing reaches a command that has not passed `validateInput`. */
import type { FlowToolIssue, JsonSchema, ValidationResult } from '../model/index.js';
import { checkValue } from './check-value.js';
import { copyPlain, toPointer } from './plain.js';
import { readSchema } from './read-schema.js';

/** How much work an input may cause. */
export type InputLimits = Readonly<{
  /** How deep arrays and objects may be nested, 32 by default. */
  maxDepth?: number;
  /** How many array items and properties the whole input may have, 10,000 by default. */
  maxItems?: number;
  /** How long each string may be, in UTF-16 units, 100,000 by default. */
  maxStringLength?: number;
  /** How many issues are collected before the check ends, 20 by default and at least 1. */
  maxIssues?: number;
}>;

/** The limits of {@link validateInput} where none are given. */
export const defaultInputLimits: Readonly<Required<InputLimits>> = Object.freeze({
  maxDepth: 32,
  maxItems: 10_000,
  maxStringLength: 100_000,
  maxIssues: 20,
});

/**
 * Checks untrusted input against a schema and applies its defaults.
 *
 * It never throws, and it reads no more of the input than the limits allow. The answer is a copy: the
 * input itself is not changed and not kept.
 *
 * The rules are those of JSON Schema, with these differences:
 *
 * - An object may have only the properties its schema names, unless `additionalProperties` says otherwise.
 *   In `oneOf` and `anyOf`, an alternative also accepts the names of the schema around it.
 *   A schema with neither a type nor properties, such as `{}`, allows any value.
 * - `default` is applied to a missing property, and to a missing input.
 * - The input must be plain data: no function, no instance of a class, no `NaN` or `Infinity`. A property
 *   that is `undefined` counts as missing.
 * - The names `__proto__` and `constructor` are refused everywhere, also in free-form data.
 * - A schema that `validateSchema` refuses accepts nothing.
 *
 * @param schema - the schema
 * @param value - what the agent sent
 * @param limits - how much work the input may cause
 * @returns the completed value, or the issues. A message never repeats the input
 * @example
 * ```ts
 * const schema: JsonSchema = {
 *   type: 'object',
 *   properties: { ids: arrayOf({ type: 'string' }), limit: { type: 'integer', minimum: 1, default: 20 } },
 *   required: ['ids'],
 * };
 * validateInput(schema, { ids: ['a'] }); // { ok: true, value: { ids: ['a'], limit: 20 } }
 * validateInput(schema, { ids: [1] }); // issues: [{ path: '/ids/0', message: 'must be string, not integer' }]
 * ```
 */
export function validateInput(schema: JsonSchema, value: unknown, limits: InputLimits = {}): ValidationResult {
  const all = { ...defaultInputLimits, ...limits };
  const maxIssues = Math.max(1, all.maxIssues);
  const issues: FlowToolIssue[] = [];
  try {
    const { schema: rules, issues: unsupported } = readSchema(schema);
    const [first] = unsupported;
    if (first) {
      const message = `cannot be checked, because the schema is not supported. At "${first.path}": ${first.message}`;
      return { ok: false, issues: [{ path: '', message }] };
    }
    const plain = copyPlain(value === undefined ? rules.default : value, all, (path, message) => {
      issues.push({ path: toPointer(path), message });
      return issues.length < maxIssues;
    });
    const isClean = (): boolean => issues.length === 0;
    if (plain !== undefined && isClean()) {
      const completed = checkValue(rules, plain, { path: [], issues, maxIssues });
      if (isClean()) return { ok: true, value: completed };
    }
    return { ok: false, issues };
  } catch {
    // A getter or a proxy that throws, or more nesting than the stack holds when `maxDepth` allows it.
    return { ok: false, issues: [{ path: '', message: 'could not be read' }] };
  }
}
