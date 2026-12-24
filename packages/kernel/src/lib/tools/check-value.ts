/*
 * Checks plain data against a schema of the supported subset and applies its defaults. Both sides are
 * trusted here: the value is a copy from `plain.ts` and the schema has passed `validateSchema`. The work is
 * bounded by the size of the value times the size of the schema. Not part of the public API.
 */
import type { FlowToolIssue, JsonSchema, JsonSchemaType, JsonValue } from '../model/index.js';
import { clonePlain, toPointer, type PathSegment } from './plain.js';

type JsonObject = Readonly<Record<string, JsonValue>>;

/** Where the check is and what it has found. It ends when `issues` holds `maxIssues`. */
export type Check = Readonly<{ path: PathSegment[]; issues: FlowToolIssue[]; maxIssues: number }>;

/**
 * What a schema inside `oneOf` or `anyOf` inherits from the schema around it, which describes the same
 * value: the names that one knows, or `open` when it allows any name.
 */
type Scope = ReadonlySet<string> | 'open' | undefined;

const isFull = ({ issues, maxIssues }: Check): boolean => issues.length >= maxIssues;

function report(check: Check, message: string): void {
  if (!isFull(check)) check.issues.push({ path: toPointer(check.path), message });
}

const isArray = (value: JsonValue): value is readonly JsonValue[] => Array.isArray(value);
const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !isArray(value);

function typeOf(value: JsonValue): JsonSchemaType {
  if (value === null) return 'null';
  if (isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value as 'object' | 'string' | 'boolean';
}

function equals(a: JsonValue, b: JsonValue): boolean {
  if (a === b) return true;
  if (isArray(a)) {
    return isArray(b) && a.length === b.length && a.every((item, index) => equals(item, b[index] ?? null));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const entries = Object.entries(a);
  return (
    entries.length === Object.keys(b).length &&
    entries.every(([name, item]) => {
      const other = Object.hasOwn(b, name) ? b[name] : undefined;
      return other !== undefined && equals(item, other);
    })
  );
}

/** The types a schema allows, `undefined` for all. */
function typesOf({ type }: JsonSchema): readonly JsonSchemaType[] | undefined {
  return typeof type === 'string' ? [type] : type;
}

/**
 * Checks a value.
 *
 * @param schema - a supported schema
 * @param value - plain data
 * @param check - receives the issues
 * @param scope - only for a schema in `oneOf` or `anyOf`
 * @returns a copy with the defaults applied. It means nothing when there are issues
 */
export function checkValue(schema: JsonSchema, value: JsonValue, check: Check, scope?: Scope): JsonValue {
  const types = typesOf(schema);
  const type = typeOf(value);
  if (types && !types.includes(type) && !(type === 'integer' && types.includes('number'))) {
    report(check, `must be ${types.join(' or ')}, not ${type}`);
    return value;
  }

  let result = value;
  let inner = scope;
  if (isArray(value)) {
    result = checkItems(schema, value, check);
  } else if (isObject(value)) {
    // A schema that says nothing about properties allows any value; every other one names what it allows.
    const closed = scope !== undefined || schema.properties !== undefined || types !== undefined;
    if (closed) inner = innerScope(schema, scope);
    result = checkProperties(schema, value, check, inner);
  } else if (typeof value === 'string') {
    checkString(schema, value, check);
  } else if (typeof value === 'number') {
    checkNumber(schema, value, check);
  }

  // From here on the completed value counts, so that it passes again as it is.
  if (schema.const !== undefined && !equals(result, schema.const)) {
    report(check, `must be ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.some((allowed) => equals(result, allowed))) {
    report(check, `must be one of ${schema.enum.map((allowed) => JSON.stringify(allowed)).join(', ')}`);
  }
  if (schema.oneOf) checkBranches(schema.oneOf, true, result, check, inner);
  if (schema.anyOf) checkBranches(schema.anyOf, false, result, check, inner);
  return result;
}

function innerScope({ properties = {}, additionalProperties }: JsonSchema, scope: Scope): Scope {
  if (additionalProperties === true || typeof additionalProperties === 'object') return 'open';
  if (scope === 'open') return scope;
  return new Set([...Object.keys(properties), ...(scope ?? [])]);
}

function checkItems(schema: JsonSchema, value: readonly JsonValue[], check: Check): JsonValue {
  const { items, minItems = 0, maxItems = Infinity } = schema;
  if (value.length < minItems) report(check, `must have at least ${String(minItems)} items`);
  if (value.length > maxItems) {
    report(check, `must have at most ${String(maxItems)} items`);
    return value;
  }
  if (!items) return value;
  const result: JsonValue[] = [];
  for (const [index, item] of value.entries()) {
    if (isFull(check)) break;
    check.path.push(index);
    result.push(checkValue(items, item, check));
    check.path.pop();
  }
  return result;
}

function checkProperties(schema: JsonSchema, value: JsonObject, check: Check, names: Scope): JsonValue {
  const { properties = {}, required = [], additionalProperties, oneOf, anyOf } = schema;
  const known = (name: string): JsonSchema | undefined =>
    Object.hasOwn(properties, name) ? properties[name] : undefined;
  // With alternatives, the alternatives decide: a name may belong to one of them.
  const isRefused = (name: string): boolean =>
    additionalProperties === false ||
    (additionalProperties === undefined && !oneOf && !anyOf && typeof names === 'object' && !names.has(name));

  const entries: [string, JsonValue][] = [];
  const at = (name: string, visit: () => void): void => {
    check.path.push(name);
    visit();
    check.path.pop();
  };
  for (const [name, item] of Object.entries(value)) {
    if (isFull(check)) break;
    at(name, () => {
      const property = known(name) ?? (typeof additionalProperties === 'object' ? additionalProperties : undefined);
      if (property) entries.push([name, checkValue(property, item, check)]);
      else if (isRefused(name)) report(check, 'is not a known property');
      else entries.push([name, item]);
    });
  }
  for (const [name, property] of Object.entries(properties)) {
    if (property.default === undefined || Object.hasOwn(value, name)) continue;
    const start = clonePlain(property.default);
    at(name, () => entries.push([name, checkValue(property, start, check)]));
  }
  const result = Object.fromEntries(entries);
  for (const name of required) {
    if (!Object.hasOwn(value, name) && !Object.hasOwn(result, name))
      at(name, () => {
        report(check, 'is required');
      });
  }
  return result;
}

function checkString({ minLength = 0, maxLength = Infinity }: JsonSchema, value: string, check: Check): void {
  // JSON Schema counts characters, not UTF-16 units. There are never more of them.
  if (minLength > 0 && Array.from(value).length < minLength) {
    report(check, `must have at least ${String(minLength)} characters`);
  }
  if (value.length > maxLength && Array.from(value).length > maxLength) {
    report(check, `must have at most ${String(maxLength)} characters`);
  }
}

function checkNumber(schema: JsonSchema, value: number, check: Check): void {
  const { minimum = -Infinity, maximum = Infinity, exclusiveMinimum = -Infinity, exclusiveMaximum = Infinity } = schema;
  if (value < minimum) report(check, `must be at least ${String(minimum)}`);
  if (value > maximum) report(check, `must be at most ${String(maximum)}`);
  if (value <= exclusiveMinimum) report(check, `must be more than ${String(exclusiveMinimum)}`);
  if (value >= exclusiveMaximum) report(check, `must be less than ${String(exclusiveMaximum)}`);
}

/** The alternatives only check: they hold no defaults, so the value stays as it is. */
function checkBranches(
  branches: readonly JsonSchema[],
  exactlyOne: boolean,
  value: JsonValue,
  check: Check,
  scope: Scope,
): void {
  const here = toPointer(check.path);
  let matches = 0;
  /** What is wrong according to the alternatives that are about this kind of value. */
  const near: FlowToolIssue[][] = [];
  for (const branch of branches) {
    const attempt: Check = { path: check.path, issues: [], maxIssues: check.maxIssues };
    checkValue(branch, value, attempt, scope);
    if (attempt.issues.length === 0) {
      matches++;
      if (!exactlyOne) return;
    } else if (attempt.issues.every(({ path }) => path !== here)) {
      near.push(attempt.issues);
    }
  }
  if (matches === 1) return;
  const [closest, ...others] = near;
  if (matches > 1) report(check, 'matches more than one of the allowed forms, and must match exactly one');
  else if (closest && others.length === 0)
    check.issues.push(...closest.slice(0, check.maxIssues - check.issues.length));
  else report(check, 'matches none of the allowed forms');
}
