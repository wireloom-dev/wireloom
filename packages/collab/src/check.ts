import { arrayOf, modelSchemas, validateInput, type FlowToolIssue, type JsonSchema } from '@wireloom/kernel';
import type { Kind } from './fields';

/** Far more than a browser can show, and an end for what never ends. Every issue counts: each names its element. */
const limits = { maxDepth: 100, maxItems: 20_000_000, maxStringLength: 100_000_000, maxIssues: Infinity };

/** Fields the library does not know are kept: they were in a flow, so they belong to the application. */
const schemas: Readonly<Record<Kind, JsonSchema>> = {
  node: { ...modelSchemas.Node, additionalProperties: true },
  edge: { ...modelSchemas.Edge, additionalProperties: true },
};

/** What a check has found. */
export interface Checked {
  /** A copy of each element that is in order, `undefined` in the place of the others. */
  readonly values: readonly (Readonly<Record<string, unknown>> | undefined)[];
  /** What is wrong, by the place of the element. The paths begin in the element. */
  readonly problems: ReadonlyMap<number, readonly FlowToolIssue[]>;
}

/** The part of a schema that is about some fields. */
function partOf(
  { properties = {}, required = [], ...schema }: JsonSchema,
  fields: readonly string[],
  isComplete: boolean,
): JsonSchema {
  return {
    ...schema,
    properties: Object.fromEntries(Object.entries(properties).filter(([name]) => fields.includes(name))),
    required: isComplete ? required.filter((name) => fields.includes(name)) : [],
  };
}

/**
 * Checks elements, or a part of each. All of them in one go: reading the schema costs more than checking one of them.
 *
 * @param kind - whether they are nodes or edges
 * @param elements - what to check
 * @param fields - the names of the fields they can have, when they are only parts
 * @param isComplete - whether a part has to have those of the fields that every element needs
 */
export function check(
  kind: Kind,
  elements: readonly unknown[],
  fields?: readonly string[],
  isComplete = true,
): Checked {
  const schema = arrayOf(fields ? partOf(schemas[kind], fields, isComplete) : schemas[kind]);
  const problems = new Map<number, FlowToolIssue[]>();
  const values: Checked['values'][number][] = elements.map(() => undefined);
  let left = [...elements.keys()];
  while (left.length > 0) {
    const checked = validateInput(
      schema,
      left.map((index) => elements[index]),
      limits,
    );
    if (checked.ok) {
      for (const [place, value] of (checked.value as Record<string, unknown>[]).entries()) {
        const index = left[place];
        if (index !== undefined) values[index] = value;
      }
      break;
    }
    const bad = new Set<number>();
    for (const { path, message } of checked.issues) {
      const [, place = '', ...rest] = path.split('/');
      const index = place === '' ? undefined : left[Number(place)];
      // Something is wrong with all of them together, such as their number.
      if (index === undefined) return { values: elements.map(() => undefined), problems: allWrong(elements, message) };
      bad.add(index);
      const issues = problems.get(index) ?? [];
      issues.push({ path: ['', ...rest].join('/'), message });
      problems.set(index, issues);
    }
    left = left.filter((index) => !bad.has(index));
  }
  return { values, problems };
}

const allWrong = (elements: readonly unknown[], message: string): Checked['problems'] =>
  new Map(Array.from(elements.keys(), (index) => [index, [{ path: '', message }]]));

/** Whether others can have a value: it is plain data. */
export const isShareable = (value: unknown): boolean => validateInput({}, value, { ...limits, maxIssues: 1 }).ok;

/** The names of the fields a problem is about, as they are shared. */
export function fieldAt({ path }: FlowToolIssue): string {
  const [, name = '', key] = path.split('/').map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
  return name === 'data' && key !== undefined ? `data.${key}` : name;
}
