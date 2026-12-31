import {
  fullLookIssues,
  lookIssues,
  lookSchemasOf,
  modelSchemas,
  pickProperties,
  projectEdge,
  projectNode,
  validateInput,
  type AgentAccess,
  type Edge,
  type FlowProjection,
  type FlowToolIssue,
  type JsonSchema,
  type JsonValue,
  type Node,
} from '@wireloom/kernel';
import type { TypeIssues } from '@wireloom/primitives/agent-tools';
import { has, isObject, isSame, toPointer, type JsonObject } from './json';

/*
 * One element between the document of the application and the one the agent sees. An agent changes what it sees, and
 * the rest of the element stays as it is.
 */

export type ElementKind = 'nodes' | 'edges';
type Element = Node | Edge;

/** How much one event may bring. A diagram of 5,000 nodes has a tenth of it. */
export const limits = { maxDepth: 40, maxItems: 1_000_000, maxStringLength: 1_000_000 };

/** Said of what the projection hides and of what never was there, in the same words. */
export const notShared = 'This is not a part of the shared state.';
const notReplaced = 'This can only be changed part by part, not replaced or removed.';

const looks = ['type', 'data', 'hidden', 'zIndex', 'ariaLabel'];

interface Rules {
  /** What an agent may write. The same as with the tools `graph.addNodes` and `graph.addEdges`. */
  readonly fields: readonly string[];
  /** What an element cannot be without, apart from the id. */
  readonly required: readonly string[];
  readonly schema: JsonSchema;
}

function rulesOf(schema: JsonSchema, fields: readonly string[], required: readonly string[]): Rules {
  return { fields, required, schema: { ...pickProperties(schema, fields), required, additionalProperties: true } };
}

const allRules = (access: AgentAccess): Readonly<Record<ElementKind, Rules>> => ({
  nodes: rulesOf(
    modelSchemas.Node,
    [
      ...['position', 'parentId', 'width', 'height', 'sourcePosition', 'targetPosition'],
      ...looks,
      ...Object.keys(lookSchemasOf(access).node),
    ],
    ['position'],
  ),
  edges: rulesOf(
    modelSchemas.Edge,
    [
      ...['source', 'target', 'sourceHandle', 'targetHandle', 'label', 'animated'],
      ...looks,
      ...Object.keys(lookSchemasOf(access).edge),
    ],
    ['source', 'target'],
  ),
});
const known = { safe: allRules('safe'), full: allRules('full') };

/** What an agent may write, by how much the application trusts it. */
export const rulesFor = (access: AgentAccess = 'safe'): Readonly<Record<ElementKind, Rules>> => known[access];

/** What an agent sees of an element, and `undefined` when it does not even see the id. */
export function viewOf(
  kind: ElementKind,
  element: Element,
  projection: FlowProjection | undefined,
): JsonObject | undefined {
  const view = kind === 'nodes' ? projectNode(element as Node, projection) : projectEdge(element as Edge, projection);
  return view['id'] === element.id ? view : undefined;
}

const only = <Value = unknown>(element: object, names: readonly string[]): Record<string, Value> =>
  Object.fromEntries(
    names.flatMap((name) => (has(element, name) ? [[name, Reflect.get(element, name) as Value]] : [])),
  );

/** The parts of an object that are not as they were. */
function changesOf(seen: JsonValue | undefined, wanted: JsonObject): Record<string, JsonValue> {
  const before = isObject(seen) ? seen : {};
  return Object.fromEntries(
    Object.entries(wanted).flatMap(([name, value]) =>
      value === undefined || (has(before, name) && isSame(before[name], value)) ? [] : [[name, value]],
    ),
  );
}

/**
 * What the agent has changed about the looks. What the application has set itself is not checked: it may set more
 * than an agent.
 */
function changedLooks(kind: 'node' | 'edge', seen: JsonObject, wanted: JsonObject, access?: AgentAccess): object {
  const schemas = lookSchemasOf(access)[kind];
  return Object.fromEntries(
    Object.entries(changesOf(seen, only<JsonValue>(wanted, Object.keys(schemas)))).map(([name, value]) => {
      const isStyle = typeof schemas[name]?.additionalProperties === 'object' && isObject(value);
      return [name, isStyle ? changesOf(seen[name], value) : value];
    }),
  );
}

/** An element as it was seen by an agent, and as the agent wants it. */
export interface ElementEdit {
  readonly kind: ElementKind;
  readonly id: string;
  /** The element of the application; `undefined` for a new one. */
  readonly real?: Element | undefined;
  readonly seen?: JsonObject | undefined;
  readonly wanted: JsonValue;
}

/**
 * The element after the edit, with everything the agent does not see as it was.
 *
 * @param edit - the element before, and what the agent makes of it
 * @param projection - what an agent may see
 * @param issues - gets what is wrong. The result means nothing then
 * @param typeIssues - checks the type and what its `data` holds
 * @param access - how much the application trusts the agent
 */
export function mergeElement(
  { kind, id, real, seen = {}, wanted }: ElementEdit,
  projection: FlowProjection | undefined,
  issues: FlowToolIssue[],
  typeIssues: TypeIssues = () => [],
  access?: AgentAccess,
): Element | undefined {
  const { fields, required: needed, schema } = rulesFor(access)[kind];
  const before = issues.length;
  const report = (path: readonly (string | number)[], message: string): void => {
    issues.push({ path: toPointer(kind, id, ...path), message });
  };
  if (!isObject(wanted)) {
    report([], `must be an object, one of the ${kind} by its id`);
    return undefined;
  }
  if (has(wanted, 'id') && wanted['id'] !== id) report(['id'], 'must be the name it has in the list');
  // What the element cannot be without may be hidden, and then it is not missed.
  const isNeeded = (name: string): boolean => !real || has(seen, name);
  const checked = validateInput({ ...schema, required: needed.filter(isNeeded) }, wanted, { ...limits, maxDepth: 32 });
  if (!checked.ok) {
    issues.push(...checked.issues.map(({ path, message }) => ({ path: toPointer(kind, id) + path, message })));
  }
  if (issues.length > before) return undefined;

  const { type, data } = changesOf(seen, wanted);
  const one = kind === 'nodes' ? 'node' : 'edge';
  const found = [
    ...(access === 'full' ? fullLookIssues : lookIssues)(one, changedLooks(one, seen, wanted, access)),
    ...typeIssues(
      kind,
      { ...(type !== undefined && { type }), ...(isObject(data) && { data: changesOf(seen['data'], data) }) },
      real,
    ),
  ];
  if (found.length > 0) {
    issues.push(...found.map(({ path, message }) => ({ path: toPointer(kind, id) + path, message })));
    return undefined;
  }

  /** What was written, to be looked for in what the agent will see. */
  const written: { readonly path: readonly string[]; readonly value: JsonValue }[] = [];

  /** Whether a value has parts the agent does not see. */
  const isPartlyHidden = (value: unknown, view: unknown): boolean =>
    typeof value === 'object' && value !== null && !isSame(value, view);

  const merge = (value: unknown, view: unknown, next: JsonValue, path: readonly string[]): unknown => {
    if (view !== undefined && isSame(view, next)) return value;
    if (isObject(value) && isObject(view) && isObject(next)) {
      const result: Record<string, unknown> = { ...value };
      for (const name of new Set([...Object.keys(view), ...Object.keys(next)])) {
        const inner = [...path, name];
        const child = Reflect.get(value, name) as unknown;
        if (!has(next, name)) {
          if (!has(view, name)) continue;
          if (isPartlyHidden(child, view[name])) report(inner, notReplaced);
          else Reflect.deleteProperty(result, name);
        } else if (has(view, name) || child === undefined) {
          result[name] = merge(child, view[name], next[name] as JsonValue, inner);
        } else report(inner, notShared);
      }
      return result;
    }
    if (isPartlyHidden(value, view)) report(path, notReplaced);
    written.push({ path, value: next });
    return next;
  };

  const base = real ?? { id };
  const wantedPart: JsonObject = {
    ...(has(seen, 'data') || !real ? { data: {} } : {}),
    ...only<JsonValue>(wanted, fields),
  };
  const part = merge(only(base, fields), only(seen, fields), wantedPart, []) as object;
  const rest = Object.fromEntries(Object.entries(base).filter(([name]) => !fields.includes(name)));
  const result = { ...rest, ...part } as Element;
  if (issues.length > before) return undefined;

  if (written.length > 0) {
    const shown = viewOf(kind, result, projection);
    for (const { path, value } of written) {
      let found: unknown = shown;
      for (const name of path) found = isObject(found) && has(found, name) ? found[name] : undefined;
      // Of a new element, empty data is ours and not the agent's.
      if (!isShown(value, found) && !(path[0] === 'data' && !has(wanted, 'data'))) report(path, notShared);
    }
  }
  return result;
}

/** Whether every part of a value can be seen. What the projection makes of a text is its own business. */
function isShown(value: JsonValue, view: unknown): boolean {
  if (Array.isArray(value)) {
    return (
      Array.isArray(view) &&
      value.length === view.length &&
      (value as readonly JsonValue[]).every((item, i) => isShown(item, view[i]))
    );
  }
  if (!isObject(value)) return view !== undefined;
  return (
    isObject(view) && Object.keys(value).every((name) => !has(value, name) || isShown(value[name] ?? null, view[name]))
  );
}

/** What is different between two versions of an element, as the fields to set and the ones to take away. */
export function differenceOf(
  kind: ElementKind,
  before: Element,
  after: Element,
  access?: AgentAccess,
): { readonly item: Record<string, unknown>; readonly unset: string[] } {
  const item: Record<string, unknown> = {};
  const unset: string[] = [];
  for (const name of rulesFor(access)[kind].fields) {
    const [was, is] = [Reflect.get(before, name) as unknown, Reflect.get(after, name) as unknown];
    if (was === is) continue;
    if (is === undefined) unset.push(name);
    else item[name] = is;
  }
  return { item, unset };
}
