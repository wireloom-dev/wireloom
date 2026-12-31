import type { Edge, FlowToolIssue, JsonSchema, Node } from '../model/index.js';
import { makeOptional } from './schema-helpers.js';
import { validateInput } from './validate-input.js';

/** A type of node or edge, as an agent is told about it. */
export interface DescribedType {
  /** The name, as in the field `type`. */
  readonly type: string;
  /** What it is for and how it looks. */
  readonly description?: string;
  /** What its `data` holds. */
  readonly data?: JsonSchema;
}

/** How many types a refusal names. */
const maxNamed = 30;

/**
 * What is wrong with the type of an element an agent sends, and with its `data` when the type says what they hold.
 *
 * @param types - the types there are
 * @param wanted - what the agent sent: a new element, or the fields of one that change
 * @param current - the element as it is now; `undefined` for a new one
 * @returns the issues, with paths from the element
 */
export function typeIssues(
  types: readonly DescribedType[],
  wanted: object,
  current?: Pick<Node | Edge, 'type' | 'data'>,
): FlowToolIssue[] {
  const { type: named, data } = wanted as { readonly type?: string; readonly data?: object };
  const before = current?.type ?? 'default';
  const type = named ?? before;
  const found = types.find((each) => each.type === type);
  if (!found) {
    // What the application has made itself, with a type nobody draws, stays editable.
    if (current && type === before) return [];
    const names = types.slice(0, maxNamed).map((each) => JSON.stringify(each.type));
    const more = types.length > maxNamed ? ' and others' : '';
    return [{ path: '/type', message: `is not a type of this diagram, which has ${names.join(', ')}${more}` }];
  }
  const isNew = !current || type !== before;
  if (!found.data || (!isNew && data === undefined)) return [];
  // A change names only some fields. The others stay.
  const schema = isNew || !found.data.properties ? found.data : makeOptional(found.data);
  const checked = validateInput(schema, isNew ? { ...current?.data, ...data } : data);
  return checked.ok ? [] : checked.issues.map(({ path, message }) => ({ path: `/data${path}`, message }));
}
