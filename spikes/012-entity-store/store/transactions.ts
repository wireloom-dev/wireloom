// The one write path of ADR-0015 in miniature: changes, guards, interceptors, changeset, apply, inverse.
import { untracked } from '@angular/core';
import type { Node, XY } from './model';
import type { SignalPerEntityStore } from './signal-per-entity';

export type NodeChange =
  | { readonly type: 'position'; readonly id: string; readonly position: XY; readonly dragging?: boolean }
  | { readonly type: 'select'; readonly id: string; readonly selected: boolean }
  | { readonly type: 'add'; readonly item: Node; readonly index?: number }
  | { readonly type: 'remove'; readonly id: string }
  | { readonly type: 'replace'; readonly id: string; readonly item: Node };

export interface TransactionMeta {
  readonly origin: 'user' | 'api' | 'remote' | 'history' | 'agent';
  readonly live?: boolean;
}

/** The changeset subscribers receive; they may rewrite or empty `changes` before it is applied. */
export interface NodeChangeset {
  changes: readonly NodeChange[];
  readonly meta: TransactionMeta;
}

export interface Committed {
  readonly changes: readonly NodeChange[];
  readonly inverse: readonly NodeChange[];
  readonly meta: TransactionMeta;
}

export type Guard = (changes: readonly NodeChange[], meta: TransactionMeta) => boolean;
export type Interceptor = (
  changes: readonly NodeChange[],
  next: (changes: readonly NodeChange[]) => readonly NodeChange[],
) => readonly NodeChange[];

export interface TransactionHooks {
  readonly guards?: readonly Guard[];
  readonly interceptors?: readonly Interceptor[];
  readonly emit?: (changeset: NodeChangeset) => void;
  /** Controlled mode: emit only. */
  readonly controlled?: () => boolean;
  readonly applied?: (committed: Committed) => void;
}

export class Transactions {
  /** The ids the open live transaction has touched; reconciliation keeps their live values. */
  readonly held = new Set<string>();

  constructor(
    private readonly store: SignalPerEntityStore,
    private readonly hooks: TransactionHooks = {},
  ) {}

  /** Returns what was committed, or nothing when a guard refused or the flow is controlled. */
  commit(changes: readonly NodeChange[], meta: TransactionMeta): Committed | undefined {
    for (const guard of this.hooks.guards ?? []) if (!guard(changes, meta)) return undefined;
    const changeset: NodeChangeset = { changes: this.intercept(changes, 0), meta };
    this.hooks.emit?.(changeset);
    if (this.hooks.controlled?.()) return undefined;
    const inverse = untracked(() => this.apply(changeset.changes));
    const committed = { changes: changeset.changes, inverse, meta };
    this.hooks.applied?.(committed);
    return committed;
  }

  /** A drag: emits and applies every frame, commits once with the inverse of the whole gesture. */
  live(origin: TransactionMeta['origin']): { update(changes: readonly NodeChange[]): void; end(): Committed } {
    const before = new Map<string, NodeChange>();
    let last: readonly NodeChange[] = [];
    return {
      update: (changes) => {
        for (const change of changes) if ('id' in change) this.held.add(change.id);
        const committed = this.commit(changes, { origin, live: true });
        if (!committed) return;
        last = committed.changes;
        for (const change of committed.inverse) {
          const key = `${change.type}:${'id' in change ? change.id : change.item.id}`;
          if (!before.has(key)) before.set(key, change);
        }
      },
      end: () => {
        this.held.clear();
        return { changes: last, inverse: [...before.values()].reverse(), meta: { origin, live: false } };
      },
    };
  }

  private intercept(changes: readonly NodeChange[], at: number): readonly NodeChange[] {
    const interceptor = this.hooks.interceptors?.[at];
    return interceptor ? interceptor(changes, (next) => this.intercept(next, at + 1)) : changes;
  }

  private apply(changes: readonly NodeChange[]): NodeChange[] {
    const inverse: NodeChange[] = [];
    for (const change of changes) {
      if (change.type === 'add') {
        this.store.writeNode(change.item.id, change.item);
        this.store.place(change.item.id, true, change.index);
        inverse.push({ type: 'remove', id: change.item.id });
        continue;
      }
      const node = this.store.node(change.id);
      if (!node) continue;
      switch (change.type) {
        case 'position':
          this.store.writeNode(change.id, { ...node, position: change.position });
          inverse.push({ type: 'position', id: change.id, position: node.position });
          break;
        case 'select':
          this.store.writeNode(change.id, { ...node, selected: change.selected });
          inverse.push({ type: 'select', id: change.id, selected: !!node.selected });
          break;
        case 'replace':
          this.store.writeNode(change.id, change.item);
          inverse.push({ type: 'replace', id: change.id, item: node });
          break;
        case 'remove': {
          const index = this.store.nodeIds().indexOf(change.id);
          this.store.writeNode(change.id, undefined);
          this.store.place(change.id, false);
          inverse.push({ type: 'add', item: node, index });
          break;
        }
      }
    }
    return inverse.reverse();
  }
}
