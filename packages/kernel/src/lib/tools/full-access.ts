/*
 * What an agent may write that the application trusts with everything a developer can write. The one thing that stays
 * out is code: it would run as the person who has the page open.
 */
import type { FlowToolIssue, JsonSchema } from '../model/index.js';
import { lookSchemas } from './agent-looks.js';
import { deepFreeze } from './freeze.js';
import { modelSchemas } from './model-schemas.js';
import { toPointer } from './plain.js';
import { pickProperties } from './schema-helpers.js';
import { validateInput } from './validate-input.js';

/**
 * How much an agent may say about an element. `safe`: harmless looks from a list, whoever wrote what the agent reads.
 * `full`: every field a developer has, with any CSS, addresses, class names and HTML attributes, but no code.
 */
export type AgentAccess = 'safe' | 'full';

type LookSchemas = Readonly<Record<'node' | 'edge', Readonly<Record<string, JsonSchema>>>>;

const orNull = (schema: JsonSchema): JsonSchema =>
  schema.anyOf
    ? { ...schema, anyOf: [...schema.anyOf, { type: 'null' }] }
    : { ...schema, type: [schema.type ?? 'object', 'null'].flat() as JsonSchema['type'] & object };

const more = (kind: 'Node' | 'Edge', names: readonly string[]): Record<string, JsonSchema> =>
  Object.fromEntries(
    Object.entries(pickProperties(modelSchemas[kind], names).properties ?? {}).map(([name, schema]) => [
      name,
      orNull(schema),
    ]),
  );

/** What says what a person may do with an element. */
const flags = ['selectable', 'deletable', 'focusable'];
const both = [...flags, 'class', 'ariaRole', 'domAttributes'];

const style: JsonSchema = {
  ...lookSchemas.node['style'],
  description:
    'The look: any CSS property in camel case or a variable, and its value, also with url(). A number is in pixels. ' +
    'null takes a property away.',
};

const fullSchemas: LookSchemas = deepFreeze({
  node: {
    ...more('Node', [
      ...both,
      ...['draggable', 'connectable', 'dragHandle', 'extent', 'expandParent', 'origin', 'handles'],
    ]),
    style,
  },
  edge: {
    ...lookSchemas.edge,
    ...more('Edge', [...both, 'reconnectable', 'interactionWidth', 'markerStart', 'markerEnd']),
    style: { ...style, description: 'The look of the line, with any CSS property. null takes one away.' },
  },
});

/**
 * The fields of a node and of an edge an agent may write besides its content and its place.
 *
 * @param access - how much the application trusts the agent
 */
export const lookSchemasOf = (access: AgentAccess = 'safe'): LookSchemas =>
  access === 'full' ? fullSchemas : lookSchemas;

/** Attributes with a field of their own, and those that run code or replace the content. */
const notAnAttribute = /^(on.*|id|style|class|classname|draggable|contenteditable|innerhtml|srcdoc)$/i;
const attributeName = /^[a-z][\w.:-]*$/i;
/** Whether a value runs as code. Browsers leave out spaces and control characters in the name of a protocol. */
const isScript = (value: unknown): boolean => /^(java|vb)script:/i.test(String(value).replace(/[\s\p{Cc}]/gu, ''));
const cssName = /^(--)?[a-z][\w-]*$/i;
/** Names, classes and ids, next to or inside each other. A selector that is none ends every drag with an error. */
const selector = /^[.#]?[a-z_][\w-]*(( *[>,] *| +)[.#]?[a-z_][\w-]*|[.#][a-z_][\w-]*)*$/i;
const maxLength = 10_000;

/**
 * What is wrong with the fields of {@link lookSchemasOf} for an agent with full access: the wrong kind of value, or
 * code in an attribute.
 */
export function fullLookIssues(kind: 'node' | 'edge', element: object): FlowToolIssue[] {
  const issues: FlowToolIssue[] = [];
  for (const [field, schema] of Object.entries(fullSchemas[kind])) {
    const value: unknown = Object.hasOwn(element, field) ? Reflect.get(element, field) : undefined;
    if (value === undefined) continue;
    const checked = validateInput(schema, value, { maxStringLength: maxLength });
    const report = (path: string, message: string): void => {
      issues.push({ path: toPointer([field]) + path, message });
    };
    if (!checked.ok) {
      for (const { path, message } of checked.issues) report(path, message);
      continue;
    }
    if (field === 'dragHandle' && typeof value === 'string' && !selector.test(value)) {
      report('', 'must be a selector of names, classes and ids');
    }
    if (typeof schema.additionalProperties !== 'object' || value === null) continue;
    const isAttributes = field === 'domAttributes';
    for (const [name, part] of Object.entries(value)) {
      const isName = isAttributes ? attributeName.test(name) && !notAnAttribute.test(name) : cssName.test(name);
      if (!isName) report(toPointer([name]), `is not ${isAttributes ? 'an attribute' : 'a property'} an agent may set`);
      else if (isAttributes && isScript(part)) report(toPointer([name]), 'must not hold code');
    }
  }
  return issues;
}

const permissions = ['draggable', 'connectable', 'selectable', 'deletable', 'reconnectable', 'extent'];

/**
 * Whether a change of elements lets a person do more than before. The application is asked about such a change.
 *
 * @param changes - the fields that change, one object per element
 */
export const allowsMoreOf = (changes: readonly object[] = []): boolean =>
  changes.some((change) =>
    permissions.some((name) => Object.hasOwn(change, name) && Reflect.get(change, name) !== false),
  );
