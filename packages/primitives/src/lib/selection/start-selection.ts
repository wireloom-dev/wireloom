import { DestroyRef, afterRenderEffect, computed, inject, untracked } from '@angular/core';
import { isSelectable, selectOnClick, type ClickTarget } from '@wireloom/kernel';
import {
  EdgesState,
  ElementRegistry,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  InputPipeline,
  Keymap,
  NodesState,
  SelectionState,
} from '../contracts';
import type { FlowSelection } from '../types';
import { blurDeselected } from '../utils/blur-deselected';
import { inOrder } from '../utils/in-order';
import { injectOptionReader } from '../utils/option-reader';
import { shallowEqual } from '../utils/shallow-equal';
import { WriteBack } from '../utils/write-back';

/** Selects what is clicked. The rules are the ones of the kernel. */
export function startClickSelection(): void {
  const input = inject(InputPipeline);
  const nodes = inject(NodesState);
  const edges = inject(EdgesState);
  const selection = inject(SelectionState);
  const transactions = inject(FlowTransactions);
  const elements = inject(ElementRegistry);
  const destroyRef = inject(DestroyRef);
  const multiSelection = inject(Keymap).isActive('multi-selection');
  const elementsSelectable = inject(FlowOptions).get('elementsSelectable');
  const options = injectOptionReader('elementsSelectable', 'selectNodesOnDrag', 'nodesDraggable', 'nodeDragThreshold');

  const click = (target: ClickTarget, hidesBox: boolean): void => {
    if (hidesBox) selection.setBoxActive(false);
    const changes = selectOnClick({ nodeIds: nodes.selectedIds(), edgeIds: edges.selectedIds() }, target, {
      ...options(),
      multiSelectionActive: multiSelection(),
    });
    transactions.commit(changes, { origin: 'user' });
    if (target.kind === 'node') blurDeselected(elements, changes, 'node', target.node.id);
    else if (target.kind === 'edge') blurDeselected(elements, changes, 'edge', target.edge.id);
  };
  for (const kind of ['node', 'edge', 'custom'] as const) {
    destroyRef.onDestroy(
      input.onTarget(kind, 'click', ({ part }) => {
        untracked(() => {
          const node = part.kind === 'node' && nodes.node(part.id);
          if (node) click({ kind: 'node', node }, isSelectable(node, elementsSelectable()));
          const isEdge = part.kind === 'edge' || (part.kind === 'custom' && part.selectsEdge);
          const edge = isEdge && edges.edge(part.id ?? '');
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
  const arrays = inject(WriteBack);
  const destroyRef = inject(DestroyRef);

  /** As upstream, in the order of the arrays and not in the one they were selected in. */
  const selected = (): FlowSelection =>
    untracked(() => ({
      nodes: inOrder(nodes.ids, nodeIds()).flatMap((id) => nodes.node(id) ?? []),
      edges: inOrder(edges.ids, edgeIds()).flatMap((id) => edges.edge(id) ?? []),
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
  // A flow that starts with an empty selection has nothing to tell.
  let told: readonly ReadonlySet<string>[] = [new Set(), new Set()];
  const tell = (): void => {
    const now = untracked(() => [nodeIds(), edgeIds()] as const);
    if (destroyRef.destroyed || now.every((ids, index) => shallowEqual(ids, told[index]))) return;
    told = now;
    // The box does not come back with the next node that is selected.
    if (now[0].size === 0) selection.setBoxActive(false);
    events.emit('selectionChange', selected());
  };
  // After the render, as upstream: it follows a write of the application like any other, and tells of a
  // node and an edge that change together once. It never runs on the server.
  afterRenderEffect(() => {
    // Both are read every time, or the effect would not run for the other one.
    nodeIds();
    edgeIds();
    arrays.tell(tell);
  });
}
