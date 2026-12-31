import { allowsMoreOf, type AgentAccess, type JsonSchema } from '@wireloom/kernel';
import type {
  ElementsQuery,
  FlowCommand,
  FlowCommandInput,
  FlowCommandMap,
  FlowCommandResult,
  ToolMetadata,
} from '@wireloom/primitives';
import { forAgent, issuesForAgent, type AgentCommand } from './agent-command';
import { checkGraphInput } from './check-graph-input';
import { injectDescribedTypes } from './element-type-issues';
import { GraphEdit, type EditResult, type GraphPatch, type NewEdge } from './graph-edit';
import { describeGraph, readElements, readSelection, readViewport } from './graph-read';
import {
  describeInput,
  editResult,
  elementsFor,
  inputOf,
  pageResult,
  queryInput,
  selectionResult,
  someIds,
  typesResult,
  viewportResult,
} from './graph-schemas';

type Id = keyof FlowCommandMap;
type Reads<Input> = Pick<ToolMetadata<Input>, 'description' | 'inputSchema' | 'outputSchema' | 'untrustedContent'>;
type Edits<Input> = Pick<ToolMetadata<Input>, 'description' | 'inputSchema' | 'outputSchema' | 'consequential'>;

/** A command that changes nothing. What it returns are texts of the diagram, unless it says otherwise. */
function read<Input, Result>(
  id: Id,
  title: string,
  tool: Reads<Input>,
  execute: (input: Input) => Result,
): FlowCommand<Input, Result> {
  return { id, title, execute, tool: { readOnly: true, consequential: false, untrustedContent: true, ...tool } };
}

/** A command that is one {@link GraphEdit}. */
function edit<Name extends Id>(
  id: Name,
  title: string,
  tool: Edits<FlowCommandInput<Name>>,
  toPatch: (input: FlowCommandInput<Name>) => GraphPatch,
  toResult: (done: EditResult) => FlowCommandResult<Name>,
): FlowCommand<FlowCommandInput<Name>, FlowCommandResult<Name>> {
  const run = (input: FlowCommandInput<Name>, edit: GraphEdit) => edit.apply(toPatch(input), id).then(toResult);
  const agent: Pick<AgentCommand, typeof forAgent | typeof issuesForAgent> = {
    [forAgent]: (input) => run(input as FlowCommandInput<Name>, new GraphEdit({ changesLooks: true })),
    [issuesForAgent]: (input) => checkGraphInput(input as object, id === 'graph.addNodes' || id === 'graph.addEdges'),
  };
  return {
    ...agent,
    id,
    title,
    execute: (input) => run(input, new GraphEdit()),
    tool: { readOnly: false, consequential: false, untrustedContent: false, ...tool },
  };
}

const noInput: JsonSchema = inputOf({});
const page =
  'The result is a page: when it has a `cursor` there is more, and the same call with that `cursor` returns it.';
const skips = 'The result names what was done by id, and in `skipped` what was not and why.';
const positions =
  'Positions are in flow units, x to the right and y down, and relative to the parent for a node with a `parentId`.';

const looks = 'Colours go into `style`, and what a `type` shows, such as an icon, into its `data`: see graph_getTypes.';

const reading = [
  read(
    'graph.describe',
    'Describe the diagram',
    {
      description:
        'Describes the diagram as compact text: how many nodes and edges there are, then one line per node with its id, ' +
        'type, position, size and label, then the edges that start at these nodes. Start here to learn what is in the ' +
        'diagram and which ids it has. Every filter narrows the nodes. When there is more, the last line has the cursor ' +
        'for the next call. For all fields and `data` of an element use graph_getNodes or graph_getEdges.',
      inputSchema: describeInput,
      outputSchema: { type: 'string' },
    },
    (input: FlowCommandInput<'graph.describe'>) => describeGraph(input),
  ),
  read(
    'graph.getTypes',
    'Read the types',
    {
      description:
        'Returns the types of nodes and edges there are, for the field `type`. `data` is the JSON Schema of the `data` of ' +
        'a type. Read it before you add nodes that are not plain.',
      inputSchema: noInput,
      outputSchema: typesResult,
      untrustedContent: false,
    },
    () => {
      const typesOf = injectDescribedTypes();
      return { nodes: [...(typesOf('nodes') ?? [])], edges: [...(typesOf('edges') ?? [])] };
    },
  ),
  read(
    'graph.getNodes',
    'Read nodes',
    {
      description:
        `Returns nodes with all their fields and their \`data\`, by id, type, text or connection. ${positions} ${page} ` +
        'To see what is in the diagram use graph_describe, which is much shorter.',
      inputSchema: queryInput,
      outputSchema: pageResult('nodes'),
    },
    (input: ElementsQuery | undefined) => readElements(['nodes'], input),
  ),
  read(
    'graph.getEdges',
    'Read edges',
    {
      description:
        'Returns edges with all their fields and their `data`, by id, type, text or connection. `source` and `target` are ' +
        `the ids of the nodes an edge connects. ${page}`,
      inputSchema: queryInput,
      outputSchema: pageResult('edges'),
    },
    (input: ElementsQuery | undefined) => readElements(['edges'], input),
  ),
  read(
    'graph.find',
    'Find nodes and edges',
    {
      description:
        'Finds nodes and edges at once, by a text in their id, label or `data`, by type, or by the node they are ' +
        `connected to. Use it to turn what the user calls something into an id. An element must pass every filter. ${page}`,
      inputSchema: queryInput,
      outputSchema: pageResult('nodes', 'edges'),
    },
    (input: ElementsQuery | undefined) => readElements(['nodes', 'edges'], input),
  ),
  read(
    'selection.get',
    'Read the selection',
    {
      description:
        'Returns the ids of the nodes and edges that are selected. This is what the user means by "this" or "these". ' +
        'Both lists are empty when nothing is selected.',
      inputSchema: noInput,
      outputSchema: selectionResult,
    },
    readSelection,
  ),
  read(
    'viewport.get',
    'Read the viewport',
    {
      description:
        'Returns what the user is looking at: `visible` is the rectangle of the diagram on the screen, in flow units like ' +
        'the positions of nodes, and `zoom` the scale. To list the nodes there, pass `visible` to graph_describe as `rect`. ' +
        'The size is 0 while the diagram is not on the screen.',
      inputSchema: noInput,
      outputSchema: viewportResult,
      untrustedContent: false,
    },
    readViewport,
  ),
];

const editing = (elements: ReturnType<typeof elementsFor>) => [
  edit(
    'graph.addNodes',
    'Add nodes',
    {
      description:
        'Adds nodes. Leave out `id` to get a new one; the result has it. Leave out `position` unless the place matters: such ' +
        `nodes are put in rows below the others. ${positions} Most types show \`data.label\`. ${looks} A parent must ` +
        `exist or be in the same call. ${skips}`,
      inputSchema: inputOf({ nodes: elements.newNodes }, ['nodes']),
      outputSchema: editResult('added'),
    },
    ({ nodes }) => ({ add: { nodes: nodes } }),
    ({ nodes, skipped }) => ({ added: nodes.add, skipped }),
  ),
  edit(
    'graph.addEdges',
    'Connect nodes',
    {
      description:
        'Connects nodes with edges, from `source` to `target`. Both nodes must exist. Leave out the handles when a node has ' +
        'one of a kind; the first one is taken. The rules for a connection made by hand apply, and the application may ' +
        `refuse one. Two handles are connected only once. ${skips}`,
      inputSchema: inputOf({ edges: elements.newEdges }, ['edges']),
      outputSchema: editResult('added'),
    },
    ({ edges }) => ({ add: { edges: edges as NewEdge[] } }),
    ({ edges, skipped }) => ({ added: edges.add, skipped }),
  ),
  edit(
    'graph.updateNodes',
    'Change nodes',
    {
      description:
        'Changes fields of nodes. Name only the fields to change; the others stay, and so do the fields of `data` that are ' +
        'not named. In `style`, null takes a property away; another field can be removed only when its schema takes null. A `position` is a move and ' +
        `follows the rules of graph_moveNodes. ${looks} ${skips}`,
      inputSchema: inputOf({ nodes: elements.nodes }, ['nodes']),
      outputSchema: editResult('updated'),
      consequential: ({ nodes }) => allowsMoreOf(nodes),
    },
    ({ nodes }) => ({ update: { nodes } }),
    ({ nodes, skipped }) => ({ updated: nodes.update, skipped }),
  ),
  edit(
    'graph.updateEdges',
    'Change edges',
    {
      description:
        'Changes fields of edges, such as the `label`, the `style` or the arrow heads. Name only the fields to change; the ' +
        'others stay, and so do the fields of `data` and of a style that are not named. null takes an arrow head or a ' +
        `property of a style away. To connect other nodes, remove the edge and add a new one. ${skips}`,
      inputSchema: inputOf({ edges: elements.edges }, ['edges']),
      outputSchema: editResult('updated'),
      consequential: ({ edges }) => allowsMoreOf(edges),
    },
    ({ edges }) => ({ update: { edges } }),
    ({ edges, skipped }) => ({ updated: edges.update, skipped }),
  ),
  edit(
    'graph.moveNodes',
    'Move nodes',
    {
      description:
        `Moves nodes to new positions. ${positions} The children of a node move with it. A node that the user cannot drag ` +
        'stays. A node ends as near as the grid and the area it may be in allow, so read it again when the exact place ' +
        `matters. ${skips}`,
      inputSchema: inputOf({ nodes: elements.moves }, ['nodes']),
      outputSchema: editResult('moved'),
    },
    ({ nodes }) => ({ update: { nodes: nodes.map(({ id, x, y }) => ({ id, position: { x, y } })) } }),
    ({ nodes, skipped }) => ({ moved: nodes.update, skipped }),
  ),
  edit(
    'graph.remove',
    'Delete nodes and edges',
    {
      description:
        'Deletes nodes and edges by id. The children of a deleted node and every edge connected to one go with it, and the ' +
        'result names them too. What the user cannot delete stays, and the application may refuse. The user may be asked ' +
        `first. ${skips}`,
      inputSchema: inputOf(someIds),
      outputSchema: editResult('nodes', 'edges'),
      consequential: true,
    },
    (remove) => ({ remove }),
    ({ nodes, edges, skipped }) => ({ nodes: nodes.remove, edges: edges.remove, skipped }),
  ),
  edit(
    'graph.patch',
    'Edit the diagram',
    {
      description:
        'Adds, changes and removes nodes and edges in one step, which the user can undo as one. Use it when the parts ' +
        'belong together, such as new nodes and the edges between them: give these nodes an `id` and name it in the edges. ' +
        'It removes first, then adds, then changes, each by the rules of the tool for it alone. The user may be asked ' +
        `first when something is removed. ${skips}`,
      inputSchema: inputOf({
        add: inputOf({ nodes: elements.newNodes, edges: elements.newEdges }),
        update: inputOf({ nodes: elements.nodes, edges: elements.edges }),
        remove: inputOf(someIds),
      }),
      outputSchema: editResult('added', 'updated', 'removed'),
      consequential: ({ update, remove }) =>
        (remove?.nodes?.length ?? 0) + (remove?.edges?.length ?? 0) > 0 ||
        allowsMoreOf(update?.nodes) ||
        allowsMoreOf(update?.edges),
    },
    ({ add, update, remove }) => ({
      ...(add && { add: add as GraphPatch['add'] & object }),
      ...(update && {
        update: { nodes: update.nodes ?? [], edges: update.edges ?? [] },
      }),
      ...(remove && { remove }),
    }),
    ({ nodes, edges, skipped }) => ({
      added: [...nodes.add, ...edges.add],
      updated: [...nodes.update, ...edges.update],
      removed: [...nodes.remove, ...edges.remove],
      skipped,
    }),
  ),
];

/**
 * The commands that mirror the flow instance, for an agent and for whoever else runs commands.
 *
 * @param access - how much of an element an agent may write
 */
export function graphCommands(access?: AgentAccess): readonly FlowCommand[] {
  const commands = [...reading, ...editing(elementsFor(access))] as readonly unknown[] as readonly FlowCommand[];
  for (const command of commands) own.add(command);
  return commands;
}

const own = new WeakSet();
/** Whether a command is one of these, so that its description needs no check. */
export const isGraphCommand = (command: object): boolean => own.has(command);
