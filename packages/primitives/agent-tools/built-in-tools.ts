import type { JsonSchema } from '@wireloom/kernel';
import type { FlowCommandInput, FlowCommandMap, ToolMetadata } from '@wireloom/primitives';
import { skipped } from './graph-schemas';

type BuiltInTools = { readonly [Id in keyof FlowCommandMap]?: ToolMetadata<FlowCommandInput<Id>> };

/** A command that changes something, and nothing serious. */
const harmlessChange = { readOnly: false, consequential: false, untrustedContent: false } as const;

const noInput: JsonSchema = { type: 'object', properties: {}, additionalProperties: false };
const duration: JsonSchema = {
  type: 'number',
  minimum: 0,
  description: 'How long the movement is animated, in milliseconds. Without it the change is immediate.',
};
const ids = { type: 'array', items: { type: 'string' } } as const;
const selectionAnswer: JsonSchema = {
  type: 'object',
  properties: { nodes: ids, edges: ids, skipped },
  required: ['nodes', 'edges', 'skipped'],
  additionalProperties: false,
};
const idsToSelect = (kind: string): JsonSchema => ({
  type: 'array',
  items: { type: 'string' },
  description: `The ids of the ${kind} to select, as the diagram has them. None by default.`,
});
const moved = 'Returns `true` when it was done, and `false` when the user or another change interrupted the animation.';

const texts: BuiltInTools = {
  'viewport.zoomIn': {
    description:
      'Zooms into the diagram by one step, a factor of 1.2, around the centre of what is visible. ' +
      `It changes only what the user sees, not the diagram, and stops at the largest zoom level. ${moved}`,
    inputSchema: { type: 'object', properties: { duration }, additionalProperties: false },
    ...harmlessChange,
  },
  'viewport.zoomOut': {
    description:
      'Zooms out of the diagram by one step, a factor of 1.2, around the centre of what is visible. ' +
      `It changes only what the user sees, not the diagram, and stops at the smallest zoom level. ${moved}`,
    inputSchema: { type: 'object', properties: { duration }, additionalProperties: false },
    ...harmlessChange,
  },
  'viewport.zoomTo': {
    description:
      'Zooms the diagram to a level around the centre of what is visible. 1 is the natural size, 0.5 half of it. ' +
      `A level outside the limits of the diagram becomes the nearest limit. It changes only what the user sees. ${moved}`,
    inputSchema: {
      type: 'object',
      properties: {
        zoom: { type: 'number', exclusiveMinimum: 0, description: 'The zoom level; 1 is the natural size.' },
        duration,
      },
      required: ['zoom'],
      additionalProperties: false,
    },
    ...harmlessChange,
  },
  'viewport.panBy': {
    description:
      'Moves the visible part of the diagram by a distance in screen pixels, at once. A positive `x` moves the content ' +
      'to the right and a positive `y` moves it down. It changes only what the user sees, not the position of any node. ' +
      'Returns whether the view moved; `false` means that it is at the edge of the area it may show.',
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Screen pixels to the right; negative to the left.' },
        y: { type: 'number', description: 'Screen pixels down; negative up.' },
      },
      required: ['x', 'y'],
      additionalProperties: false,
    },
    ...harmlessChange,
  },
  'viewport.set': {
    description:
      'Shows an exact part of the diagram. `x` and `y` are where the origin of the diagram is on the screen, in pixels ' +
      'from the top left corner of the canvas, and `zoom` is the scale. A field that is left out keeps its value. ' +
      `The limits for the user do not apply. It changes only what the user sees. ${moved}`,
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Screen pixels from the left edge of the canvas to the origin.' },
        y: { type: 'number', description: 'Screen pixels from the top edge of the canvas to the origin.' },
        zoom: { type: 'number', exclusiveMinimum: 0, description: 'The zoom level; 1 is the natural size.' },
        duration,
      },
      additionalProperties: false,
    },
    ...harmlessChange,
  },
  'viewport.fitView': {
    description:
      'Moves and zooms the view so that the whole diagram is visible, or only the nodes named in `nodeIds`. Use it after ' +
      'adding or moving nodes, or to show a node to the user. The zoom stays within the limits of the diagram, so a very ' +
      'large one may not fit completely. It changes only what the user sees, not the diagram. Returns `true` when it was ' +
      'done, and `false` when there was no visible node to show or the user interrupted the animation.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeIds: {
          type: 'array',
          items: { type: 'string', description: 'The id of a node.' },
          minItems: 1,
          description: 'The nodes to show. Without it, all of them. Ids that do not exist are ignored.',
        },
        padding: {
          type: 'number',
          minimum: 0,
          description: 'The space to keep free around the nodes, in screen pixels. Without it, 5% of the canvas.',
        },
        duration,
      },
      additionalProperties: false,
    },
    ...harmlessChange,
  },
  'selection.selectAll': {
    description:
      'Selects every node and every edge of the diagram that is shown and can be selected. What is selected already ' +
      'stays selected. It changes only the selection, not the content of the diagram, and returns nothing.',
    inputSchema: noInput,
    ...harmlessChange,
  },
  'selection.clear': {
    description:
      'Deselects every node and every edge. It deletes nothing and changes only the selection. It can run only while ' +
      'something is selected, and returns nothing.',
    inputSchema: noInput,
    ...harmlessChange,
  },
  'selection.move': {
    description:
      'Moves every selected node that can be dragged by the same distance, in units of the diagram: a positive x moves ' +
      'to the right, a positive y moves down. The nodes may move less, because they stay inside their areas and on ' +
      'the grid when there is one. It can run only while such a node is selected, and returns nothing.',
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'How far to the right.' },
        y: { type: 'number', description: 'How far down.' },
      },
      required: ['x', 'y'],
      additionalProperties: false,
    },
    ...harmlessChange,
  },
  'selection.set': {
    description:
      'Selects exactly the given nodes and edges and deselects everything else. Ids that do not exist and elements ' +
      'that cannot be selected are left out. It changes only the selection, not the content of the diagram. The result ' +
      'names what is selected now by id, and in `skipped` what is not and why.',
    inputSchema: {
      type: 'object',
      properties: { nodes: idsToSelect('nodes'), edges: idsToSelect('edges') },
      additionalProperties: false,
    },
    outputSchema: selectionAnswer,
    ...harmlessChange,
  },
  'selection.delete': {
    description:
      'Deletes the selected nodes and edges, the children of a deleted node and every edge connected to a deleted ' +
      'node. Elements the application has marked as not deletable stay, and the application may refuse the deletion ' +
      'or reduce it. It can run only while something is selected, takes no input, and returns the ids of the nodes ' +
      'and edges that were deleted; both lists are empty when nothing was.',
    inputSchema: noInput,
    outputSchema: { type: 'object', properties: { nodes: ids, edges: ids }, required: ['nodes', 'edges'] },
    readOnly: false,
    consequential: true,
    untrustedContent: false,
  },
  'connection.cancel': {
    description:
      'Gives up the connection the user is making right now, whether it is dragged from a handle or waits for the ' +
      'second click. No edge is added and no existing edge changes. It can only run while the user is making a ' +
      'connection; it does not remove edges. It takes no input and returns nothing.',
    inputSchema: noInput,
    ...harmlessChange,
  },
  'flow.setInteractive': {
    description:
      'Locks or unlocks the diagram for the person who uses it. While it is locked, nodes cannot be dragged, ' +
      'handles cannot be connected and nothing can be selected; the viewport can still be moved. ' +
      'It changes no node and no edge, and returns nothing. Use it only when the user asks for it.',
    inputSchema: {
      type: 'object',
      properties: {
        interactive: {
          type: 'boolean',
          description: '`true` unlocks the diagram, `false` locks it.',
        },
      },
      required: ['interactive'],
      additionalProperties: false,
    },
    readOnly: false,
    // Unlocking also takes back what the application has switched off, so the application is asked.
    consequential: ({ interactive }) => interactive,
    untrustedContent: false,
  },
};

/** What an agent is told about the commands of the library, by the id of the command. */
export const builtInTools: ReadonlyMap<string, ToolMetadata> = new Map(
  Object.entries(texts) as [string, ToolMetadata][],
);
