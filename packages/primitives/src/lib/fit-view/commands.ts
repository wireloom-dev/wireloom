import { inject } from '@angular/core';
import { FitViewController, NodesState } from '../contracts';
import type { FlowCommand, FlowCommandInput, FlowCommandResult } from '../types';

type FitViewCommand = FlowCommand<FlowCommandInput<'viewport.fitView'>, FlowCommandResult<'viewport.fitView'>>;

export const fitView: FitViewCommand = {
  id: 'viewport.fitView',
  execute: ({ nodeIds, ...options } = {}) =>
    inject(FitViewController).fitView(nodeIds ? { ...options, nodes: nodeIds.map((id) => ({ id })) } : options),
  canExecute: () => inject(NodesState).ids().length > 0,
  tool: {
    title: 'Fit the diagram into view',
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
        duration: {
          type: 'number',
          minimum: 0,
          description: 'How long the movement is animated, in milliseconds. Without it the change is immediate.',
        },
      },
      additionalProperties: false,
    },
    readOnly: false,
    consequential: false,
    untrustedContent: false,
  },
};
