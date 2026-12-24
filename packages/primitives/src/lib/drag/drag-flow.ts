import { DestroyRef, Injector, inject, runInInjectionContext, untracked } from '@angular/core';
import { getAncestorIds, type DragModifier, type InternalNode, type dragSession } from '@wireloom/kernel';
import {
  EdgesState,
  ElementRegistry,
  FlowClock,
  FlowDiagnostics,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  Keymap,
  NodesState,
  SelectionState,
  ViewportState,
} from '../contracts';
import { DRAG_MODIFIERS } from '../tokens';
import { injectExtensions } from '../utils/extensions';
import { inOrder } from '../utils/in-order';
import { injectOptionReader } from '../utils/option-reader';

/** What the kernel knows about the flow during a step. */
export type DragContext = Parameters<typeof dragSession.start>[1];

/** The flow, as a drag sees it. One for all drags. */
export class DragFlow {
  readonly injector = inject(Injector);
  readonly destroyRef = inject(DestroyRef);
  readonly nodes = inject(NodesState);
  readonly edges = inject(EdgesState);
  readonly viewport = inject(ViewportState);
  readonly selection = inject(SelectionState);
  readonly transactions = inject(FlowTransactions);
  readonly events = inject(FlowEvents);
  readonly clock = inject(FlowClock);
  readonly elements = inject(ElementRegistry);
  private readonly diagnostics = inject(FlowDiagnostics);
  private readonly multiSelection = inject(Keymap).isActive('multi-selection');

  private readonly nodesDraggable = inject(FlowOptions).get('nodesDraggable');
  private readonly options = injectOptionReader(
    'nodesDraggable',
    'nodeDragThreshold',
    'snapToGrid',
    'snapGrid',
    'nodeExtent',
    'nodeOrigin',
    'autoPanOnNodeDrag',
    'autoPanSpeed',
  );
  private readonly startOptions = injectOptionReader('elementsSelectable', 'selectNodesOnDrag');

  /** What `withDragModifiers()` has registered, to be run in the injection context of the flow. */
  private readonly modifiers = injectExtensions(DRAG_MODIFIERS).map(
    (modifier): DragModifier =>
      (positions, context) =>
        runInInjectionContext(this.injector, () => modifier(positions, context)),
  );

  /** How many pixels a press moves before it drags. */
  threshold(): number {
    return Math.max(0, untracked(this.options).nodeDragThreshold);
  }

  /** Whether a node is there and can be dragged. Its own field wins. */
  isDraggable(id: string): boolean {
    return untracked(() => {
      const node = this.nodes.node(id);
      return node !== undefined && (node.draggable ?? this.nodesDraggable());
    });
  }

  /** The options that decide what the start of a drag selects. */
  selectionOptions() {
    return untracked(() => ({
      ...this.startOptions(),
      multiSelectionActive: this.multiSelection(),
    }));
  }

  /** The flow as it is now. The kernel gets it anew for every step. */
  context(): DragContext {
    return untracked(() => ({
      viewport: this.viewport.viewport(),
      geometry: {
        nodes: this.nodes.lookup(),
        children: (id) => this.nodes.children(id),
        size: this.viewport.size(),
      },
      options: {
        ...this.options(),
        multiSelectionActive: this.multiSelection(),
        modifiers: this.modifiers,
        onError: (code, message) => {
          this.diagnostics.report(code, message);
        },
      },
    }));
  }

  /**
   * The nodes a drag may take, and the ones above them. The kernel walks through all nodes to find the
   * dragged ones, so it gets these instead of the whole graph.
   *
   * @param pressed - the pressed node, `null` for the box around the selected nodes
   */
  candidates(pressed: string | null): ReadonlyMap<string, InternalNode> {
    return untracked(() => {
      const all = this.nodes.lookup();
      const wanted = new Set(this.nodes.selectedIds());
      if (pressed !== null) wanted.add(pressed);
      // The first one in the order of the flow decides about the grid, and is the node of the events of the box.
      const ordered = inOrder(this.nodes.ids, wanted);
      const found = new Map<string, InternalNode>();
      const add = (id: string): void => {
        const node = all.get(id);
        if (node) found.set(id, node);
      };
      ordered.forEach(add);
      for (const id of ordered)
        getAncestorIds(id, all)
          .filter((ancestor) => !found.has(ancestor))
          .forEach(add);
      return found;
    });
  }
}
