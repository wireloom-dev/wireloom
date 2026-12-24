import { signal, type Injector, type WritableSignal } from '@angular/core';
import type { CommittedTransaction, Node, NodeChange } from '@wireloom/kernel';
import {
  EdgesState,
  FlowClock,
  FlowDiagnostics,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  NodesState,
} from '../../contracts';
import { FakeClock, FakeEdgesState, createFlowInjector, provideFake } from '../../testing-internal';
import type { ArrayBinding, FlowOptionSource } from '../../types';

/*
 * What the specs of this directory share. It has no test in it: with this name it may use the test
 * helpers of the library, is type checked, and is neither run as a spec nor shipped or counted.
 */

/** A flow around the real state and the real write path, for the specs of this directory. */
export interface NodesHarness {
  readonly injector: Injector;
  readonly state: NodesState;
  readonly transactions: FlowTransactions;
  readonly clock: FakeClock;
  /** What the application binds. */
  readonly array: WritableSignal<readonly Node[] | undefined>;
  readonly binding: ArrayBinding;
  /** Every array the flow has written back. */
  readonly written: Node[][];
  /** Every problem, as `code: message`. */
  readonly reported: string[];
  /** Every changeset, as it was emitted. */
  readonly emitted: NodeChange[][];
  readonly committed: CommittedTransaction[];
}

/** How the application shares its array. */
export type Mode = 'two-way' | 'one-way' | 'default' | 'controlled';

/** @param mode - what the application does; by default it binds `[(nodes)]` */
export function createNodes(
  nodes: readonly Node[] = [],
  options: FlowOptionSource = {},
  mode: Mode = 'two-way',
): NodesHarness {
  const reported: string[] = [];
  const clock = new FakeClock();
  const injector = createFlowInjector(
    { provide: EdgesState, useClass: FakeEdgesState },
    { provide: FlowClock, useValue: clock },
    provideFake(FlowDiagnostics, {
      report: (code, message) => reported.push(`${code}: ${message}`),
      log: () => undefined,
    }),
  );
  injector.get(FlowOptions).connect({ ...options, controlled: () => mode === 'controlled' });
  const events = injector.get(FlowEvents);
  const emitted: NodeChange[][] = [];
  const committed: CommittedTransaction[] = [];
  events.on('nodeChanges', (changeset) => emitted.push(changeset.toArray()));
  events.on('transaction', (transaction) => committed.push(transaction));

  const state = injector.get(NodesState);
  const array = signal<readonly Node[] | undefined>(mode === 'default' ? undefined : nodes);
  const written: Node[][] = [];
  const binding = state.connectArray({
    value: array,
    initial: signal(mode === 'default' ? nodes : undefined),
    write: (next) => {
      written.push(next);
      if (mode === 'two-way') array.set(next);
    },
  });
  binding.sync();
  return {
    injector,
    state,
    transactions: injector.get(FlowTransactions),
    clock,
    array,
    binding,
    written,
    reported,
    emitted,
    committed,
  };
}

/** Nodes that note who looks at them. */
export class WatchedNodes {
  private readonly reads = new Map<string, number>();

  watch(node: Node): Node {
    return new Proxy(node, {
      get: (target, field) => {
        this.reads.set(target.id, (this.reads.get(target.id) ?? 0) + 1);
        return Reflect.get(target, field) as unknown;
      },
    });
  }

  /** The ids of the nodes somebody has read a field of since the last call. */
  take(): string[] {
    const ids = [...this.reads.keys()];
    this.reads.clear();
    return ids;
  }
}
