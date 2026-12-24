/* Builds the input schema of a command from the schemas of the data model. */
import type { JsonSchema } from '../model/index.js';

/** The schemas of the named properties. A name the schema does not have is a mistake of the author. */
function propertiesOf(schema: JsonSchema, names: readonly string[]): [string, JsonSchema][] {
  const all = schema.properties ?? {};
  return names.map((name) => {
    const property = Object.hasOwn(all, name) ? all[name] : undefined;
    if (!property) throw new TypeError(`The schema has no property "${name}".`);
    return [name, property];
  });
}

/**
 * The schema of an object with some of its properties. What was required stays required.
 *
 * @param schema - the schema of an object
 * @param names - the properties to keep
 * @returns a new frozen schema
 * @throws TypeError when the schema has no property of that name
 */
export function pickProperties(schema: JsonSchema, names: readonly string[]): JsonSchema {
  return Object.freeze({
    ...schema,
    properties: Object.freeze(Object.fromEntries(propertiesOf(schema, names))),
    required: Object.freeze((schema.required ?? []).filter((name) => names.includes(name))),
  });
}

/**
 * The schema of an object with some of its properties no longer required. A property with a `default`
 * still gets it when it is missing.
 *
 * @param schema - the schema of an object
 * @param names - the properties that may be missing, all of them by default
 * @returns a new frozen schema
 * @throws TypeError when the schema has no property of that name
 * @example
 * ```ts
 * // An update of a node: the id, and whatever changes.
 * const update = makeOptional(pickProperties(modelSchemas.Node, ['id', 'position', 'data']), ['position', 'data']);
 * ```
 */
export function makeOptional(schema: JsonSchema, names?: readonly string[]): JsonSchema {
  const optional = names && propertiesOf(schema, names).map(([name]) => name);
  return Object.freeze({
    ...schema,
    required: Object.freeze((schema.required ?? []).filter((name) => optional && !optional.includes(name))),
  });
}

/**
 * The schema of an array.
 *
 * @param items - the schema of each item
 * @param options - the description of the list and how many items it may have
 * @returns a new frozen schema
 */
export function arrayOf(
  items: JsonSchema,
  options: Readonly<Pick<JsonSchema, 'description' | 'minItems' | 'maxItems'>> = {},
): JsonSchema {
  return Object.freeze({ ...options, type: 'array', items });
}
