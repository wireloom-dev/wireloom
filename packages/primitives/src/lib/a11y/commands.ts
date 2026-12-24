import { inject } from '@angular/core';
import { moveNodes, type XYPosition } from '@wireloom/kernel';
import {
  FlowDiagnostics,
  FlowOptions,
  FlowTransactions,
  NodesState,
  SelectionState,
  ViewportState,
} from '../contracts';
import { DRAG_MODIFIERS } from '../tokens';
import type { FlowCommand, FlowCommandInput } from '../types';
import { injectExtensions } from '../utils/extensions';
import { FocusedElement } from './focused-element';

const tool = { readOnly: false, consequential: false, untrustedContent: false } as const;

/** What the arrow keys run. */
export const moveSelection: FlowCommand<XYPosition, undefined> = {
  id: 'selection.move',
  execute: (step) => {
    const nodes = inject(NodesState);
    const options = inject(FlowOptions);
    const diagnostics = inject(FlowDiagnostics);
    const selected = new Set(nodes.selectedIds());
    const nodeChanges = moveNodes(
      // In the order of the flow, because the first one decides about the grid.
      nodes.ids().filter((id) => selected.has(id)),
      step,
      {
        viewport: inject(ViewportState).viewport(),
        geometry: { nodes: nodes.lookup(), children: (id) => nodes.children(id) },
        options: {
          nodesDraggable: options.get('nodesDraggable')(),
          snapToGrid: options.get('snapToGrid')(),
          snapGrid: options.get('snapGrid')(),
          nodeExtent: options.get('nodeExtent')(),
          nodeOrigin: options.get('nodeOrigin')(),
          // They run now, in the injection context of the flow, which is the one of a command.
          modifiers: injectExtensions(DRAG_MODIFIERS),
          onError: (code, message) => {
            diagnostics.report(code, message);
          },
        },
      },
    );
    inject(FlowTransactions).commit({ nodeChanges }, { origin: 'user', label: 'move' });
    inject(FocusedElement).announceMove(step);
    return undefined;
  },
  canExecute: () => {
    const nodes = inject(NodesState);
    const nodesDraggable = inject(FlowOptions).get('nodesDraggable');
    return nodes.selectedIds().some((id) => nodes.node(id)?.draggable ?? nodesDraggable());
  },
  tool: {
    title: 'Move the selection',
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
    ...tool,
  },
};

const ids = (kind: string) =>
  ({
    type: 'array',
    items: { type: 'string' },
    description: `The ids of the ${kind} to select, as the diagram has them. None by default.`,
  }) as const;

/** What Enter, Space and Escape run on a node or an edge. */
export const setSelection: FlowCommand<FlowCommandInput<'selection.set'>, undefined> = {
  id: 'selection.set',
  execute: (elements) => {
    const selection = inject(SelectionState);
    selection.setBoxActive(false);
    selection.replace(elements);
    return undefined;
  },
  tool: {
    title: 'Select elements',
    description:
      'Selects exactly the given nodes and edges and deselects everything else. Ids that do not exist and elements ' +
      'that cannot be selected are left out. It changes only the selection, not the content of the diagram, and ' +
      'returns nothing.',
    inputSchema: {
      type: 'object',
      properties: { nodes: ids('nodes'), edges: ids('edges') },
      additionalProperties: false,
    },
    ...tool,
  },
};
