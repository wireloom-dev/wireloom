import { DestroyRef, inject, untracked } from '@angular/core';
import { getElementsToRemove, removeChange } from '@wireloom/kernel';
import { EdgesState, FlowDeletion, FlowEvents, FlowTransactions, NodesState } from '../contracts';
import type { DeleteElementsOptions, DeletedElements, FlowElements } from '../types';

/** What the kernel says goes together, past the guards, in one transaction. */
export class DefaultFlowDeletion extends FlowDeletion {
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly transactions = inject(FlowTransactions);
  private readonly events = inject(FlowEvents);
  private readonly destroyRef = inject(DestroyRef);
  /** Counts the flows that had this service. An answer for one that has ended comes too late. */
  private flow = 0;

  // It waits only where it has to: without an asynchronous guard the elements are gone when it returns.
  override async deleteElements({ nodes, edges }: DeleteElementsOptions): Promise<DeletedElements> {
    const { flow } = this;
    const meta = this.transactions.openMeta() ?? { origin: 'api', label: 'delete' };
    const candidates = untracked(() =>
      getElementsToRemove({
        nodesToRemove: nodes,
        edgesToRemove: edges,
        nodes: this.nodes.list(),
        // Not `list()`: these have the default options, which may say that an edge stays.
        edges: this.edges.ids().flatMap((id) => this.edges.edge(id) ?? []),
      }),
    );
    let accepted: FlowElements | null = null;
    if (!isEmpty(candidates)) {
      const answer = untracked(() => this.transactions.beforeDelete(candidates));
      accepted = answer instanceof Promise ? await answer : answer;
    }
    if (!accepted || flow !== this.flow || this.destroyRef.destroyed) return { deletedNodes: [], deletedEdges: [] };

    // As they are now: the flow may have changed while a guard made up its mind.
    const found = this.find(accepted);
    const removed = { nodes: new Set<string>(), edges: new Set<string>() };
    // What is left in the changesets is what goes, in every state mode: an interceptor or a handler may keep some.
    const stops = [
      this.events.on('nodeChanges', (changes) => {
        for (const { id } of changes.getByType('remove')) removed.nodes.add(id);
      }),
      this.events.on('edgeChanges', (changes) => {
        for (const { id } of changes.getByType('remove')) removed.edges.add(id);
      }),
    ];
    try {
      this.transactions.commit(
        {
          nodeChanges: found.nodes.map(({ id }) => removeChange(id)),
          edgeChanges: found.edges.map(({ id }) => removeChange(id)),
        },
        meta,
      );
      // Inside `transact` the write happens when its function has returned.
      if (this.transactions.openMeta()) await Promise.resolve();
    } finally {
      for (const stop of stops) stop();
    }

    const deleted = {
      nodes: found.nodes.filter(({ id }) => removed.nodes.has(id)),
      edges: found.edges.filter(({ id }) => removed.edges.has(id)),
    };
    if (deleted.edges.length > 0) this.events.emit('edgesDelete', deleted.edges);
    if (deleted.nodes.length > 0) this.events.emit('nodesDelete', deleted.nodes);
    if (!isEmpty(deleted)) this.events.emit('delete', deleted);
    return { deletedNodes: deleted.nodes, deletedEdges: deleted.edges };
  }

  /** Forgets the deletions whose guards have not answered, because the flow ends. */
  reset(): void {
    this.flow += 1;
  }

  private find({ nodes, edges }: FlowElements): FlowElements {
    return untracked(() => ({
      nodes: nodes.flatMap(({ id }) => this.nodes.node(id) ?? []),
      edges: edges.flatMap(({ id }) => this.edges.edge(id) ?? []),
    }));
  }
}

const isEmpty = ({ nodes, edges }: FlowElements): boolean => nodes.length + edges.length === 0;
