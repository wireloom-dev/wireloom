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
import { injectOptionReader } from '../utils/option-reader';
import { FocusedElement } from './focused-element';

/** What the arrow keys run. */
export const moveSelection: FlowCommand<XYPosition, undefined> = {
  id: 'selection.move',
  title: 'Move the selection',
  execute: (step) => {
    const nodes = inject(NodesState);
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
          ...injectOptionReader('nodesDraggable', 'snapToGrid', 'snapGrid', 'nodeExtent', 'nodeOrigin')(),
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
};

/** What Enter, Space and Escape run on a node or an edge. */
export const setSelection: FlowCommand<FlowCommandInput<'selection.set'>, undefined> = {
  id: 'selection.set',
  title: 'Select elements',
  execute: (elements) => {
    const selection = inject(SelectionState);
    selection.setBoxActive(false);
    selection.replace(elements);
    return undefined;
  },
};
