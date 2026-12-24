import { computed, inject, signal, untracked } from '@angular/core';
import {
  clearSelection,
  isSelectable,
  replaceSelection,
  selectAll,
  type SelectedIds,
  type SelectionChanges,
  type SelectionRect,
} from '@wireloom/kernel';
import { EdgesState, FlowOptions, FlowTransactions, NodesState, SelectionState, type ElementIds } from '../contracts';

/** The selection of the nodes and edges themselves. The rules are functions of the kernel, the writes transactions. */
export class DefaultSelectionState extends SelectionState {
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly transactions = inject(FlowTransactions);
  private readonly elementsSelectable = inject(FlowOptions).get('elementsSelectable');
  private readonly drawn = signal<SelectionRect | null>(null);
  private readonly box = signal(false);

  override readonly nodeIds = this.nodes.selectedIds;
  override readonly edgeIds = this.edges.selectedIds;
  override readonly rect = this.drawn.asReadonly();
  /** There is nothing to put a box around once the nodes are deselected or deleted. */
  override readonly boxActive = computed(() => this.box() && this.nodeIds().length > 0);

  override select(elements: ElementIds): void {
    this.write((selected) => {
      const { nodeIds, edgeIds } = this.selectable(elements);
      return replaceSelection(selected, {
        nodeIds: [...new Set([...selected.nodeIds, ...nodeIds])],
        edgeIds: [...new Set([...selected.edgeIds, ...edgeIds])],
      });
    });
  }

  override deselect({ nodes, edges }: ElementIds): void {
    const [nodesToo, edgesToo] = [new Set(nodes), new Set(edges)];
    this.write(({ nodeIds, edgeIds }) =>
      clearSelection({
        nodeIds: nodeIds.filter((id) => nodesToo.has(id)),
        edgeIds: edgeIds.filter((id) => edgesToo.has(id)),
      }),
    );
  }

  override replace(elements: ElementIds): void {
    this.write((selected) => replaceSelection(selected, this.selectable(elements)));
  }

  override selectAll(): void {
    this.write(() =>
      selectAll(
        this.nodes.list(),
        this.edges.ids().flatMap((id) => this.edges.edge(id) ?? []),
        this.elementsSelectable(),
      ),
    );
  }

  override clear(): void {
    this.write(clearSelection);
  }

  override setRect(rect: SelectionRect | null): void {
    this.drawn.set(rect);
  }

  override setBoxActive(active: boolean): void {
    this.box.set(active);
  }

  private write(rule: (selected: SelectedIds) => SelectionChanges): void {
    untracked(() => this.transactions.commit(rule({ nodeIds: this.nodeIds(), edgeIds: this.edgeIds() })));
  }

  /** The elements that exist and can be selected, each once. */
  private selectable({ nodes = [], edges = [] }: ElementIds): SelectedIds {
    const only = (ids: readonly string[], find: (id: string) => Parameters<typeof isSelectable>[0] | undefined) =>
      [...new Set(ids)].filter((id) => {
        const element = find(id);
        return element && isSelectable(element, this.elementsSelectable());
      });
    return {
      nodeIds: only(nodes, (id) => this.nodes.node(id)),
      edgeIds: only(edges, (id) => this.edges.edge(id)),
    };
  }
}
