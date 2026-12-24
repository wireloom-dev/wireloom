import { DestroyRef, afterRenderEffect, computed, inject, untracked } from '@angular/core';
import { isSelectable, selectOnClick, type ClickTarget } from '@wireloom/kernel';
import {
  EdgesState,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  InputPipeline,
  Keymap,
  NodesState,
  SelectionState,
} from '../contracts';
import type { FlowSelection } from '../types';
import { shallowEqual } from '../utils/shallow-equal';

/** Selects what is clicked. The rules are the ones of the kernel. */
export function startClickSelection(): void {
  const input = inject(InputPipeline);
  const nodes = inject(NodesState);
  const edges = inject(EdgesState);
  const selection = inject(SelectionState);
  const transactions = inject(FlowTransactions);
  const destroyRef = inject(DestroyRef);
  const multiSelection = inject(Keymap).isActive('multi-selection');
  const options = inject(FlowOptions);
  const elementsSelectable = options.get('elementsSelectable');
  const nodesDraggable = options.get('nodesDraggable');
  const nodeDragThreshold = options.get('nodeDragThreshold');
  const selectNodesOnDrag = options.get('selectNodesOnDrag');

  const click = (target: ClickTarget, hidesBox: boolean): void => {
    if (hidesBox) selection.setBoxActive(false);
    const changes = selectOnClick({ nodeIds: nodes.selectedIds(), edgeIds: edges.selectedIds() }, target, {
      elementsSelectable: elementsSelectable(),
      multiSelectionActive: multiSelection(),
      selectNodesOnDrag: selectNodesOnDrag(),
      nodesDraggable: nodesDraggable(),
      nodeDragThreshold: nodeDragThreshold(),
    });
    transactions.commit(changes, { origin: 'user' });
  };
  for (const kind of ['node', 'edge'] as const) {
    destroyRef.onDestroy(
      input.onTarget(kind, 'click', ({ part }) => {
        untracked(() => {
          const node = part.kind === 'node' && nodes.node(part.id);
          if (node) click({ kind: 'node', node }, isSelectable(node, elementsSelectable()));
          const edge = part.kind === 'edge' && edges.edge(part.id);
          if (edge) click({ kind: 'edge', edge }, isSelectable(edge, elementsSelectable()));
        });
      }),
    );
  }
  // As upstream, the application hears of the click while the selection is still there.
  destroyRef.onDestroy(
    inject(FlowEvents).on('paneClick', () => {
      click({ kind: 'pane' }, true);
    }),
  );
  // The state may outlive the flow, in a provider. The rectangle goes with its gesture.
  destroyRef.onDestroy(() => {
    selection.setBoxActive(false);
  });
}

/** Tells the application what is selected, and what happens to the box around it. */
export function startSelectionEvents(): void {
  const input = inject(InputPipeline);
  const events = inject(FlowEvents);
  const nodes = inject(NodesState);
  const edges = inject(EdgesState);
  const selection = inject(SelectionState);
  const destroyRef = inject(DestroyRef);

  const selected = (): FlowSelection =>
    untracked(() => ({
      nodes: nodes.selectedIds().flatMap((id) => nodes.node(id) ?? []),
      edges: edges.selectedIds().flatMap((id) => edges.edge(id) ?? []),
    }));

  for (const [type, output] of [
    ['click', 'selectionClick'],
    ['context-menu', 'selectionContextMenu'],
  ] as const) {
    destroyRef.onDestroy(
      input.onTarget('nodes-selection', type, ({ event }) => {
        events.emit(output, { event, nodes: selected().nodes });
      }),
    );
  }

  // Sets, because the order of the ids is no part of the selection.
  const nodeIds = computed(() => new Set(nodes.selectedIds()), { equal: shallowEqual });
  const edgeIds = computed(() => new Set(edges.selectedIds()), { equal: shallowEqual });
  let told = false;
  // After the render, as upstream: it follows a write of the application like any other, and tells of a
  // node and an edge that change together once. It never runs on the server.
  afterRenderEffect(() => {
    // Both are read every time, or the effect would not run for the other one.
    const [nodeCount, edgeCount] = [nodeIds().size, edgeIds().size];
    // A flow that starts with an empty selection has nothing to tell.
    told ||= nodeCount + edgeCount > 0;
    if (!told) return;
    // The box does not come back with the next node that is selected.
    if (nodeCount === 0) selection.setBoxActive(false);
    events.emit('selectionChange', selected());
  });
}
