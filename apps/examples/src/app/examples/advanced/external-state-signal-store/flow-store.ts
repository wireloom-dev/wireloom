import { Injectable, computed, signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/core';
import { initialEdges, initialNodes } from './graph';

interface FlowState {
  readonly nodes: Node[];
  readonly edges: Edge[];
  readonly selection: readonly string[];
}

/**
 * A stand-in for an NgRx SignalStore, which the workspace does not have
 * (plan/icr/WP-336-dependencies.md). It has the same shape: state that only its methods change, read through
 * signals, and `computed` values derived from it. With `signalStore()` the three parts below are `withState`,
 * `withComputed` and `withMethods`.
 */
@Injectable()
export class FlowStore {
  private readonly state = signal<FlowState>({ nodes: initialNodes, edges: initialEdges, selection: [] });

  readonly nodes = computed(() => this.state().nodes);
  readonly edges = computed(() => this.state().edges);
  readonly summary = computed(() => {
    const { selection } = this.state();
    return selection.length > 0 ? `selected: ${selection.join(', ')}` : 'nothing selected';
  });

  setNodes(nodes: Node[]): void {
    this.patch({ nodes });
  }

  setEdges(edges: Edge[]): void {
    this.patch({ edges });
  }

  select(selection: readonly string[]): void {
    this.patch({ selection });
  }

  private patch(part: Partial<FlowState>): void {
    this.state.update((state) => ({ ...state, ...part }));
  }
}
