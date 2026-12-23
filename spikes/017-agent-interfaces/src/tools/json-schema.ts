/** The subset of JSON Schema the library's own tool schemas use. A schema outside it is a programming error. */
export interface JsonSchema {
  readonly type: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean';
  readonly description?: string;
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  /** Absent means `false`: unknown properties are refused. */
  readonly additionalProperties?: boolean;
  readonly items?: JsonSchema;
  readonly enum?: readonly string[];
  readonly default?: unknown;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
}

export interface Issue {
  /** JSON Pointer into the input. */
  readonly path: string;
  readonly message: string;
}

export type Validation = { ok: true; value: unknown } | { ok: false; issues: readonly Issue[] };

const MAX_DEPTH = 32;
const MAX_NODES = 50_000;
const MAX_ISSUES = 20;
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/** Validates untrusted input, applies defaults and returns a fresh copy; the input is never changed. */
export function validate(schema: JsonSchema, input: unknown): Validation {
  const issues: Issue[] = [];
  let budget = MAX_NODES;
  const issue = (path: string, message: string) => {
    if (issues.length < MAX_ISSUES) issues.push({ path, message });
  };

  // Free-form values (`data`): plain JSON only, within the same depth and size limits.
  const copy = (value: unknown, path: string, depth: number): unknown => {
    if (--budget < 0 || depth > MAX_DEPTH) return issue(path, 'too large or too deep');
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : issue(path, 'must be a finite number');
    if (Array.isArray(value)) return value.map((item, i) => copy(item, `${path}/${i}`, depth + 1));
    if (!isObject(value)) return issue(path, 'must be a JSON value');
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN.has(key)) issue(`${path}/${key}`, 'reserved property name');
      else out[key] = copy(item, `${path}/${key}`, depth + 1);
    }
    return out;
  };

  const walk = (s: JsonSchema, value: unknown, path: string, depth: number): unknown => {
    if (--budget < 0 || depth > MAX_DEPTH) return issue(path, 'too large or too deep');
    switch (s.type) {
      case 'object': {
        if (!isObject(value)) return issue(path, 'must be an object');
        const properties = s.properties ?? {};
        const out: Record<string, unknown> = {};
        for (const key of s.required ?? []) {
          if (!Object.hasOwn(value, key)) issue(`${path}/${key}`, 'is required');
        }
        for (const [key, item] of Object.entries(value)) {
          const property = Object.hasOwn(properties, key) ? properties[key] : undefined;
          if (property) out[key] = walk(property, item, `${path}/${key}`, depth + 1);
          else if (s.additionalProperties && !FORBIDDEN.has(key)) out[key] = copy(item, `${path}/${key}`, depth + 1);
          else issue(`${path}/${key}`, 'unknown property');
        }
        for (const [key, property] of Object.entries(properties)) {
          if (!Object.hasOwn(out, key) && property.default !== undefined) out[key] = structuredClone(property.default);
        }
        return out;
      }
      case 'array': {
        if (!Array.isArray(value)) return issue(path, 'must be an array');
        if (s.minItems !== undefined && value.length < s.minItems) issue(path, `needs at least ${s.minItems} items`);
        if (s.maxItems !== undefined && value.length > s.maxItems)
          return issue(path, `allows at most ${s.maxItems} items`);
        const items = s.items;
        return value.map((item, i) =>
          items ? walk(items, item, `${path}/${i}`, depth + 1) : copy(item, `${path}/${i}`, depth + 1),
        );
      }
      case 'string': {
        if (typeof value !== 'string') return issue(path, 'must be a string');
        if (s.minLength !== undefined && value.length < s.minLength)
          issue(path, `needs at least ${s.minLength} characters`);
        if (s.maxLength !== undefined && value.length > s.maxLength)
          issue(path, `allows at most ${s.maxLength} characters`);
        if (s.enum && !s.enum.includes(value)) issue(path, `must be one of ${s.enum.join(', ')}`);
        return value;
      }
      case 'number':
      case 'integer': {
        if (typeof value !== 'number' || !Number.isFinite(value)) return issue(path, 'must be a finite number');
        if (s.type === 'integer' && !Number.isInteger(value)) issue(path, 'must be an integer');
        if (s.minimum !== undefined && value < s.minimum) issue(path, `must be at least ${s.minimum}`);
        if (s.maximum !== undefined && value > s.maximum) issue(path, `must be at most ${s.maximum}`);
        return value;
      }
      case 'boolean':
        return typeof value === 'boolean' ? value : issue(path, 'must be a boolean');
    }
  };

  const value = walk(schema, input, '', 0);
  return issues.length ? { ok: false, issues } : { ok: true, value };
}

function isObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
