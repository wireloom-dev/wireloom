// The array source and the four state modes: `[(nodes)]`, `[nodes]`, `[defaultNodes]`, `controlled`.
import {
  assertNotInReactiveContext,
  booleanAttribute,
  Component,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
  type OnChanges,
} from '@angular/core';
import type { Edge, Geometry, Node } from '../store/model';
import { SignalPerEntityStore } from '../store/signal-per-entity';
import { Transactions, type NodeChange, type NodeChangeset } from '../store/transactions';
import { Canvas, STORE } from './canvas';

@Component({
  selector: 'app-array-flow',
  imports: [Canvas],
  template: `<app-canvas />`,
  providers: [{ provide: STORE, useFactory: () => inject(ArrayFlow).store }],
})
export class ArrayFlow implements OnChanges {
  readonly nodes = model<readonly Node[]>();
  readonly edges = model<readonly Edge[]>([]);
  readonly defaultNodes = input<readonly Node[]>();
  readonly controlled = input(false, { transform: booleanAttribute });
  /** Write the array back when a live transaction ends instead of on every frame. */
  readonly deferWriteBack = input(false);
  readonly nodeChanges = output<NodeChangeset>();

  readonly store = new SignalPerEntityStore();
  readonly transactions: Transactions = new Transactions(this.store, {
    controlled: () => this.controlled(),
    emit: (changeset) => {
      this.nodeChanges.emit(changeset);
    },
    applied: (committed) => {
      if (!(committed.meta.live && this.deferWriteBack())) this.writeBack();
    },
  });
  /** How often the array was reconciled; a write-back must not come back as one. */
  reconciliations = 0;
  private seenNodes: readonly Node[] | undefined;
  private seenEdges: readonly Edge[] | undefined;

  constructor() {
    // For writes that bypass the bindings (`flow.nodes.set(…)` through a view query). The one waived
    // "no effect that copies state": it synchronises signals with a keyed structure.
    effect(() => {
      this.nodes();
      this.edges();
      this.defaultNodes();
      untracked(() => {
        this.reconcile();
      });
    });
  }

  /** On delivery, before the flow's own template runs: the first render needs no second pass. */
  ngOnChanges(): void {
    this.reconcile();
  }

  getInternalNode(id: string): { node: Node; geometry: Geometry } | undefined {
    this.reconcile();
    const node = this.store.node(id);
    const geometry = this.store.geometry(id);
    return node && geometry ? { node, geometry } : undefined;
  }

  setNodes(next: readonly Node[] | ((current: readonly Node[]) => readonly Node[])): void {
    this.reconcile();
    const current = untracked(() => this.store.snapshot());
    const value = typeof next === 'function' ? next(current) : next;
    this.transactions.commit(diff(current, value), { origin: 'api' });
  }

  /** Ends a live transaction: a deferred write-back happens now. */
  commitLive(live: ReturnType<Transactions['live']>): void {
    live.end();
    if (this.deferWriteBack() && !this.controlled()) this.writeBack();
  }

  private writeBack(): void {
    const next = this.store.snapshot();
    this.seenNodes = next;
    this.nodes.set(next);
  }

  /** Three reference checks when nothing is pending, so every imperative read can afford it. */
  private reconcile(): void {
    const edges = untracked(this.edges);
    const nodes = untracked(this.nodes) ?? (this.seenNodes === undefined ? untracked(this.defaultNodes) : undefined);
    const newNodes = nodes !== undefined && nodes !== this.seenNodes;
    if (edges === this.seenEdges && !newNodes) return;
    // A `computed` or a template may call a read, and must not write signals: it sees the current state.
    try {
      assertNotInReactiveContext(ArrayFlow);
    } catch {
      return;
    }
    if (edges !== this.seenEdges) {
      this.seenEdges = edges;
      this.store.setEdges(edges);
    }
    if (newNodes) {
      this.seenNodes = nodes;
      this.reconciliations++;
      this.store.setNodes(nodes, this.transactions.held);
    }
  }
}

function diff(current: readonly Node[], next: readonly Node[]): NodeChange[] {
  const before = new Map(current.map((n) => [n.id, n]));
  const changes: NodeChange[] = [];
  next.forEach((item, index) => {
    const old = before.get(item.id);
    if (!old) changes.push({ type: 'add', item, index });
    else if (old !== item) changes.push({ type: 'replace', id: item.id, item });
    before.delete(item.id);
  });
  for (const id of before.keys()) changes.push({ type: 'remove', id });
  return changes;
}
