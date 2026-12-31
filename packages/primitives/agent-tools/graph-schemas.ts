import {
  arrayOf,
  lookSchemasOf,
  makeOptional,
  modelSchemas,
  pickProperties,
  type AgentAccess,
  type JsonSchema,
} from '@wireloom/kernel';

/*
 * The schemas of the graph commands, from the ones of the data model. What an agent may write leaves out
 * what is not its business: classes and HTML attributes, what the library measures, and everything that says
 * what a person may do with an element, or an agent could allow itself what the application forbids. Styles
 * and arrow heads have schemas of their own, because not every style is harmless. With full access the
 * kernel adds the rest.
 */

/** How many elements one call may name. */
const maxItems = 500;

const text = (description: string): JsonSchema => ({ type: 'string', description });
const whole = (minimum: number, maximum: number, description: string): JsonSchema => ({
  type: 'integer',
  minimum,
  maximum,
  description,
});

export const inputOf = (properties: Readonly<Record<string, JsonSchema>>, required: string[] = []): JsonSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

const idList = (description: string): JsonSchema => arrayOf({ type: 'string' }, { description, maxItems });
export const someIds = {
  nodes: idList('The ids of the nodes.'),
  edges: idList('The ids of the edges.'),
};

const looks = ['type', 'data', 'width', 'height', 'hidden', 'sourcePosition', 'targetPosition', 'zIndex', 'ariaLabel'];
const nodeFields = ['id', 'position', ...looks];
const edgeFields = ['id', 'type', 'label', 'data', 'hidden', 'animated', 'zIndex', 'ariaLabel'];

const some = (what: string, items: JsonSchema): JsonSchema =>
  arrayOf(items, { description: `The ${what}, at least one.`, minItems: 1, maxItems });

const moves = some('nodes to move', {
  ...modelSchemas.XYPosition,
  properties: { id: text('The id of the node.'), ...modelSchemas.XYPosition.properties },
  required: ['id', 'x', 'y'],
  description: 'A node and its new position, in flow units. For a node with a parentId, measured from the parent.',
});

/** The lists of an edit, by what is done and to what. */
export function elementsFor(access: AgentAccess | undefined) {
  /** The fields of an element, and how it looks. */
  const withLooks = (kind: 'node' | 'edge', schema: JsonSchema): JsonSchema => ({
    ...schema,
    properties: { ...schema.properties, ...lookSchemasOf(access)[kind] },
  });
  const nodeOf = (...more: string[]): JsonSchema =>
    withLooks('node', pickProperties(modelSchemas.Node, [...nodeFields, ...more]));
  const edgeOf = (...more: string[]): JsonSchema =>
    withLooks('edge', pickProperties(modelSchemas.Edge, [...edgeFields, ...more]));
  return {
    newNodes: some('nodes to add', makeOptional(nodeOf('parentId'))),
    newEdges: some('edges to add', makeOptional(edgeOf('source', 'target', 'sourceHandle', 'targetHandle'), ['id'])),
    nodes: some('nodes to change', makeOptional(nodeOf(), ['position', 'data'])),
    edges: some('edges to change', edgeOf()),
    moves,
  };
}

const page = {
  cursor: text('Where the page before ended, from its result. Leave the other fields as they were.'),
  limit: whole(1, 200, 'How many to return at most, 20 by default.'),
  maxLength: whole(1_200, 16_000, 'How many characters to return at most, 1500 by default.'),
};

/** The input of `graph.describe`. */
export const describeInput = inputOf({
  ids: idList('Only the nodes with these ids.'),
  type: text('Only the nodes of this type.'),
  search: text('Only the nodes with this text in their id or label, in upper or lower case.'),
  around: text('Only the node with this id and the nodes an edge connects it to.'),
  rect: { ...modelSchemas.Rect, description: 'Only the nodes that touch this rectangle, in flow units.' },
  ...page,
});

/** The input of the commands that read elements. */
export const queryInput = inputOf({
  ids: idList('Only the elements with these ids.'),
  type: text('Only the elements of this type.'),
  search: text('Only the elements with this text in their id, label or data, in upper or lower case.'),
  connectedTo: text('The id of a node: only its edges, and the nodes at their other ends.'),
  ...page,
});

const typeList: JsonSchema = { type: 'array', items: { type: 'object', additionalProperties: true } };
/** The result of `graph.getTypes`. */
export const typesResult = inputOf({ nodes: typeList, edges: typeList }, ['nodes', 'edges']);

const ids: JsonSchema = { type: 'array', items: { type: 'string' } };
/** What an edit left alone. */
export const skipped: JsonSchema = {
  type: 'array',
  items: inputOf({ id: { type: 'string' }, reason: { type: 'string' } }, ['id', 'reason']),
  description: 'What was left as it was, and why.',
};

/** The result of an edit: lists of ids by these names, and what was skipped. */
export const editResult = (...names: readonly string[]): JsonSchema =>
  inputOf({ ...Object.fromEntries(names.map((name) => [name, ids])), skipped }, [...names, 'skipped']);

/** The result of a command that reads elements. */
export const pageResult = (...names: readonly string[]): JsonSchema => {
  const list: JsonSchema = { type: 'array', items: { type: 'object', additionalProperties: true } };
  return inputOf({ ...Object.fromEntries(names.map((name) => [name, list])), cursor: { type: 'string' } }, [...names]);
};

/** The result of `selection.get`. */
export const selectionResult = inputOf({ nodes: ids, edges: ids }, ['nodes', 'edges']);

/** The result of `viewport.get`. */
export const viewportResult = inputOf({ ...modelSchemas.Viewport.properties, visible: modelSchemas.Rect }, [
  'x',
  'y',
  'zoom',
  'visible',
]);
