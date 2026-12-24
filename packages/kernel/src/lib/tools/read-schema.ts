/*
 * Reads a schema of unknown origin and refuses what the validator does not check, so that no rule is silently
 * ignored. Not part of the public API.
 */
import type { FlowToolIssue, JsonSchema, JsonValue } from '../model/index.js';
import { checkValue } from './check-value.js';
import { copyPlain, toPointer, type PathSegment } from './plain.js';

const limits = { maxDepth: 64, maxItems: 100_000, maxStringLength: 100_000 };

const types = new Set<unknown>(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);

const isArray = (value: JsonValue): value is readonly JsonValue[] => Array.isArray(value);
const isObject = (value: JsonValue): value is Readonly<Record<string, JsonValue>> =>
  typeof value === 'object' && value !== null && !isArray(value);
const isFilledList = (value: JsonValue): value is readonly JsonValue[] => isArray(value) && value.length > 0;

type Rule = Readonly<{ allows: (value: JsonValue) => boolean; expected: string }>;
const text: Rule = { allows: (value) => typeof value === 'string', expected: 'a string' };
const number: Rule = { allows: (value) => typeof value === 'number', expected: 'a number' };
const count: Rule = {
  allows: (value) => typeof value === 'number' && Number.isInteger(value) && value >= 0,
  expected: 'a whole number, 0 or more',
};
const anything: Rule = { allows: () => true, expected: '' };
const schemas: Rule = { allows: isFilledList, expected: 'a list of schemas that is not empty' };
// What is inside a keyword that holds schemas is checked as a schema.
const schema: Rule = anything;

/** Every supported keyword. The compiler keeps it equal to the type of the kernel model. */
const rules: Readonly<Record<keyof JsonSchema, Rule>> = {
  type: {
    allows: (value) => (isFilledList(value) ? value.every((item) => types.has(item)) : types.has(value)),
    expected: `one or more of ${[...types].join(', ')}`,
  },
  title: text,
  description: text,
  default: anything,
  enum: { allows: isFilledList, expected: 'a list of values that is not empty' },
  const: anything,
  oneOf: schemas,
  anyOf: schemas,
  properties: { allows: isObject, expected: 'an object of schemas' },
  required: {
    allows: (value) => isArray(value) && value.every((name) => typeof name === 'string'),
    expected: 'a list of property names',
  },
  additionalProperties: schema,
  items: schema,
  minItems: count,
  maxItems: count,
  minLength: count,
  maxLength: count,
  minimum: number,
  maximum: number,
  exclusiveMinimum: number,
  exclusiveMaximum: number,
};

/**
 * A copy of a schema that the validator can trust, and what is wrong with it.
 *
 * @param value - a schema, or anything else
 */
export function readSchema(value: unknown): { schema: JsonSchema; issues: FlowToolIssue[] } {
  const issues: FlowToolIssue[] = [];
  const path: PathSegment[] = [];
  const add = (at: readonly PathSegment[], message: string): void => {
    issues.push({ path: toPointer(at), message });
  };

  function read(current: JsonValue, inAlternative: boolean): void {
    if (!isObject(current)) {
      add(path, 'A schema must be an object.');
      return;
    }
    const before = issues.length;
    for (const [keyword, item] of Object.entries(current)) {
      path.push(keyword);
      const rule = Object.hasOwn(rules, keyword) ? rules[keyword as keyof JsonSchema] : undefined;
      if (!rule) add(path, `The keyword "${keyword}" is not supported.`);
      else if (!rule.allows(item)) add(path, `The keyword "${keyword}" must be ${rule.expected}.`);
      else if (keyword === 'default' && inAlternative) {
        // Applying it could make the value match another alternative than the one it was applied for.
        add(path, 'The keyword "default" is not supported inside "oneOf" and "anyOf".');
      } else readInside(keyword, item, inAlternative);
      path.pop();
    }
    if (current['oneOf'] !== undefined && current['anyOf'] !== undefined) {
      add(path, 'The keywords "oneOf" and "anyOf" are not supported in one schema.');
    }
    if (issues.length === before && current['default'] !== undefined) {
      const wrong: FlowToolIssue[] = [];
      checkValue(current, current['default'], { path: [], issues: wrong, maxIssues: 1 });
      for (const issue of wrong) {
        add([...path, 'default'], `The default does not satisfy the schema: "${issue.path}" ${issue.message}.`);
      }
    }
  }

  function readInside(keyword: string, item: JsonValue, inAlternative: boolean): void {
    const isAlternative = keyword === 'oneOf' || keyword === 'anyOf';
    if (keyword === 'items' || (keyword === 'additionalProperties' && typeof item !== 'boolean')) {
      read(item, inAlternative);
    } else if (keyword === 'properties' || isAlternative) {
      for (const [name, child] of Object.entries(item as Readonly<Record<string, JsonValue>>)) {
        path.push(name);
        read(child, inAlternative || isAlternative);
        path.pop();
      }
    }
  }

  const copy = copyPlain(value, limits, (at, message) => {
    add(at, `The schema ${message}.`);
    return false;
  });
  if (copy !== undefined && issues.length === 0) read(copy, false);
  return { schema: copy as JsonSchema, issues };
}
