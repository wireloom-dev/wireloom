import { DestroyRef, Injector, inject, runInInjectionContext, signal, untracked } from '@angular/core';
import {
  EdgeChangeset,
  NodeChangeset,
  createTransaction,
  type CommittedTransaction,
  type Connection,
  type Edge,
  type Transaction,
  type TransactionChanges,
  type TransactionMeta,
} from '@wireloom/kernel';
import {
  EdgesState,
  FlowDiagnostics,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  NodesState,
  type LiveTransaction,
} from '../../contracts';
import { CHANGE_INTERCEPTORS, FLOW_GUARDS } from '../../tokens';
import type { ChangeInterceptor, FlowElements, FlowGuards, MaybePromise, Unregister } from '../../types';
import { injectExtensions } from '../../utils/extensions';
import { injectLazy } from '../../utils/inject-lazy';
import { whenReady } from '../../utils/maybe-promise';
import { WriteBack } from '../../utils/write-back';
import { complete, concernsEdges, concernsNodes, fitting, inverseOf, isEmpty, metaOf } from './changes';
import { TransactionRecord } from './transaction-record';

declare const ngDevMode: unknown;

/** A list that values are added to and taken from while a flow runs. */
class Additions<T> {
  private readonly entries = new Set<{ readonly value: T }>();

  add(value: T): Unregister {
    const entry = { value };
    this.entries.add(entry);
    return () => this.entries.delete(entry);
  }
  list(): T[] {
    return Array.from(this.entries, ({ value }) => value);
  }
}

/** The write path. The steps of a write are in {@link DefaultFlowTransactions.write}. */
export class DefaultFlowTransactions extends FlowTransactions {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly options = inject(FlowOptions);
  private readonly events = inject(FlowEvents);
  private readonly diagnostics = injectLazy(FlowDiagnostics);
  private readonly nodes = injectLazy(NodesState);
  private readonly edges = injectLazy(EdgesState);
  private readonly arrays = inject(WriteBack);

  private readonly providedInterceptors = injectExtensions(CHANGE_INTERCEPTORS);
  private readonly providedGuards = injectExtensions(FLOW_GUARDS);
  private readonly addedInterceptors = new Additions<ChangeInterceptor>();
  private readonly addedGuards = new Additions<FlowGuards>();

  /** What was written inside the `transact` that runs. The state shows it until the function returns. */
  private open: TransactionRecord | undefined;
  /** Ends the drafts of the states the open `transact` has written to. */
  private readonly drafts = new Map<'nodes' | 'edges', Unregister>();
  /** The elements each live transaction has written. */
  private readonly live = new Set<ReadonlySet<string>>();
  private readonly published: (() => void)[] = [];
  private publishing = false;
  private readonly writeCheck = signal(0);

  override transact<Result>(fn: () => Result, meta: Partial<TransactionMeta> = {}): Result {
    this.assertWritable();
    if (this.open) return fn();
    this.arrays.arrive();
    const own = metaOf(meta, 'api');
    this.openRecord(own);
    let result: Result;
    let changes: TransactionChanges | undefined;
    try {
      result = fn();
      changes = untracked(() => this.open?.changes());
    } finally {
      this.takeBackDraft();
    }
    if (changes) this.commit(changes, own);
    return result;
  }

  override commit(
    changes: Partial<TransactionChanges>,
    meta: Partial<TransactionMeta> = {},
  ): CommittedTransaction | undefined {
    this.assertWritable();
    return untracked(() => {
      if (!this.open) return this.write(complete(changes), metaOf(meta, 'api'));
      this.draft(complete(changes));
      return undefined;
    });
  }

  override openMeta(): TransactionMeta | undefined {
    return this.open?.meta;
  }

  override begin(meta: Partial<TransactionMeta>): LiveTransaction {
    const own = metaOf(meta, 'user');
    const record = this.record({ ...own, live: true });
    const written = new Set<string>();
    let running = true;
    this.live.add(written);

    const end = (action: () => CommittedTransaction | undefined): CommittedTransaction | undefined => {
      this.assertWritable();
      if (!running) return undefined;
      running = false;
      // While the state still knows which fields are the ones of this transaction.
      this.arrays.arrive();
      // First, so that the state writes back at once what it applies from here on.
      this.live.delete(written);
      return untracked(() => this.apart(action));
    };

    return {
      meta: record.meta,
      update: (changes) => {
        this.assertWritable();
        return untracked(() =>
          this.apart(() => {
            if (!running) return undefined;
            const controlled = this.controlled();
            if (controlled) record.remember();
            const offered = this.offer(complete(changes), record.meta);
            // A handler may have ended the transaction.
            const step = offered && (running as boolean) ? record.add(offered, controlled) : undefined;
            if (!step || controlled) return undefined;
            for (const { id } of [...step.nodeChanges, ...step.edgeChanges]) written.add(id);
            this.apply(step);
            this.publish('transactionFrame', step);
            return step;
          }),
        );
      },
      commit: () =>
        end(() => {
          const changes = record.changes();
          if (!changes || this.controlled()) return undefined;
          // Nothing is left to apply; a write-back that waited for the frame is due.
          if (concernsNodes(changes)) this.nodes().apply([]);
          if (concernsEdges(changes)) this.edges().apply([]);
          return this.finish(changes, record.inverse(), own);
        }),
      rollback: () => {
        end(() => {
          this.restore(record);
          return undefined;
        });
      },
    };
  }

  override isLive(id: string): boolean {
    for (const written of this.live) if (written.has(id)) return true;
    return false;
  }

  override intercept(interceptor: ChangeInterceptor): Unregister {
    return this.addedInterceptors.add(interceptor);
  }

  override guard(guards: FlowGuards): Unregister {
    return this.addedGuards.add(guards);
  }

  override canConnect(connection: Connection | Edge): boolean {
    return runInInjectionContext(this.injector, () =>
      this.guards('canConnect', this.options.get('isValidConnection')()).every((guard) => guard(connection)),
    );
  }

  override beforeConnect(connection: Connection): MaybePromise<Edge | Connection | null> {
    const guards = this.guards('beforeConnect', this.options.get('beforeConnect')());
    return this.ask<Edge | Connection>(
      // An edge from the guard before may leave the handles out; a connection has them.
      guards.map((guard) => (value) => guard({ sourceHandle: null, targetHandle: null, ...value })),
      connection,
    );
  }

  override beforeReconnect(newEdge: Edge, oldEdge: Edge): MaybePromise<Edge | null> {
    const guards = this.guards('beforeReconnect', this.options.get('beforeReconnect')());
    return this.ask(
      guards.map((guard) => (edge: Edge) => guard(edge, oldEdge)),
      newEdge,
    );
  }

  override beforeDelete(elements: FlowElements): MaybePromise<FlowElements | null> {
    return this.ask(this.guards('beforeDelete', this.options.get('beforeDelete')()), elements);
  }

  /** One write, from the interceptors to the channel `transaction`. */
  private write(changes: TransactionChanges, meta: TransactionMeta): CommittedTransaction | undefined {
    const offered = this.offer(changes, meta);
    if (!offered) return undefined;
    if (this.controlled()) {
      this.log(meta, offered);
      return undefined;
    }
    // The handlers and interceptors may have written.
    const arrived = this.arrays.arrive();
    const nodes = this.nodes();
    const edges = this.edges();
    const step = fitting(
      offered,
      (id) => nodes.node(id) !== undefined,
      (id) => edges.edge(id) !== undefined,
    );
    // Only a removal has to know its place. The rest needs no more than the nodes it changes.
    const whole = step.nodeOrder !== undefined || step.nodeChanges.some(({ type }) => type === 'remove');
    const nodesBefore = whole
      ? nodes.list()
      : Array.from(new Set(step.nodeChanges.map(({ id }) => id))).flatMap((id) => nodes.node(id) ?? []);
    // Not `edge(id)`: it has the default options filled in, which are not the application's.
    const inverse = inverseOf(step, nodesBefore, concernsEdges(step) ? edges.list() : []);
    // Every change says what is so already. The elements keep their identity.
    if (isEmpty(inverse)) return undefined;
    this.arrays.hold();
    try {
      this.apply(step);
    } finally {
      this.arrays.release(arrived);
    }
    return this.finish(step, inverse, meta);
  }

  /** Shows changes to the interceptors and to the application. Returns what they left. */
  private offer(changes: TransactionChanges, meta: TransactionMeta): TransactionChanges | undefined {
    if (isEmpty(changes)) return undefined;
    const left = this.intercepted(changes, meta);
    return left && !isEmpty(left) ? this.announce(left) : undefined;
  }

  private intercepted(changes: TransactionChanges, meta: TransactionMeta): TransactionChanges | undefined {
    const interceptors = [...this.providedInterceptors, ...this.addedInterceptors.list()];
    let left: TransactionChanges | undefined;
    const run = (index: number, current: TransactionChanges): void => {
      const interceptor = interceptors[index];
      if (!interceptor) {
        left = current;
        return;
      }
      let waiting = true;
      const next = (changed: TransactionChanges): void => {
        if (!waiting) throw new Error('A change interceptor may call next() once, before it returns.');
        waiting = false;
        run(index + 1, changed);
      };
      try {
        interceptor(current, next, meta);
      } finally {
        waiting = false;
      }
    };
    runInInjectionContext(this.injector, () => {
      run(0, changes);
    });
    return left;
  }

  /** Emits the changesets. Returns what the handlers left in them. */
  private announce(changes: TransactionChanges): TransactionChanges {
    const { nodeChanges, edgeChanges, ...order } = changes;
    const nodes = new NodeChangeset([...nodeChanges]);
    const edges = new EdgeChangeset([...edgeChanges]);
    if (!nodes.isEmpty()) this.events.emit('nodeChanges', nodes);
    if (!edges.isEmpty()) this.events.emit('edgeChanges', edges);
    return { ...order, nodeChanges: nodes.toArray(), edgeChanges: edges.toArray() };
  }

  private apply(changes: TransactionChanges): void {
    if (concernsNodes(changes)) this.nodes().apply(changes.nodeChanges, changes.nodeOrder);
    if (concernsEdges(changes)) this.edges().apply(changes.edgeChanges, changes.edgeOrder);
  }

  private finish(
    changes: TransactionChanges,
    inverse: TransactionChanges,
    meta: TransactionMeta,
  ): CommittedTransaction | undefined {
    if (isEmpty(inverse)) return undefined;
    const committed: CommittedTransaction = { ...createTransaction(meta, changes), inverse };
    this.log(meta, changes);
    this.publish('transaction', committed);
    return committed;
  }

  /** Takes back what a live transaction did. It was accepted before, so nobody is asked. */
  private restore(record: TransactionRecord): void {
    const inverse = record.inverse();
    if (isEmpty(inverse)) return;
    this.announce(inverse);
    if (this.controlled()) return;
    const step = this.record(record.meta).add(inverse);
    if (!step) return;
    this.apply(step);
    this.publish('transactionFrame', step);
  }

  /**
   * Tells the subscribers. When one of them writes, the others hear of that write after this one, so
   * everybody hears transactions in the order they were applied.
   */
  private publish(name: 'transaction', transaction: CommittedTransaction): void;
  private publish(name: 'transactionFrame', transaction: Transaction): void;
  private publish(name: 'transaction' | 'transactionFrame', transaction: Transaction): void {
    this.published.push(() => {
      this.events.emit(name, transaction as CommittedTransaction);
    });
    if (this.publishing) return;
    this.publishing = true;
    try {
      for (let tell = this.published.shift(); tell; tell = this.published.shift()) tell();
    } finally {
      this.publishing = false;
    }
  }

  /** Writes for readers inside `transact`. */
  private draft(changes: TransactionChanges): void {
    const step = this.open?.add(changes);
    if (!step) return;
    if (concernsNodes(step) && !this.drafts.has('nodes')) this.drafts.set('nodes', this.nodes().draft());
    if (concernsEdges(step) && !this.drafts.has('edges')) this.drafts.set('edges', this.edges().draft());
    this.apply(step);
  }

  /** What is written from here on is a draft, which nobody may see. */
  private openRecord(meta: TransactionMeta): TransactionRecord {
    this.arrays.hold();
    return (this.open = this.record(meta));
  }

  /** Ends the draft: the state is what it was before `transact`. */
  private takeBackDraft(): void {
    const drafts = [...this.drafts.values()];
    this.drafts.clear();
    this.open = undefined;
    untracked(() => {
      for (const end of drafts) end();
    });
    this.arrays.release();
  }

  /** Does something that is no part of the `transact` around it, such as cancelling a drag from a command. */
  private apart<Result>(action: () => Result): Result {
    const open = this.open;
    if (!open) return action();
    this.takeBackDraft();
    try {
      return action();
    } finally {
      this.openRecord(open.meta);
      for (const step of open.steps) this.draft(step);
    }
  }

  private record(meta: TransactionMeta): TransactionRecord {
    return new TransactionRecord(meta, this.nodes(), this.edges());
  }

  private controlled(): boolean {
    return this.options.get('controlled')();
  }

  private log({ origin, label }: TransactionMeta, { nodeChanges, edgeChanges }: TransactionChanges): void {
    if (ngDevMode) this.diagnostics().log(`transaction by ${origin}: ${label ?? '-'}`, nodeChanges, edgeChanges);
  }

  /**
   * Angular forbids writes in a `computed` and in a template, but not inside `untracked`, where the
   * write path runs. A write of any signal before it asks the question.
   */
  private assertWritable(): void {
    this.writeCheck.set(0);
  }

  /** Every guard for a question: the ones of the providers, the input, the ones added later. */
  private guards<Name extends keyof FlowGuards>(
    name: Name,
    input: FlowGuards[Name] | undefined,
  ): NonNullable<FlowGuards[Name]>[] {
    return [
      ...this.providedGuards.map((guards) => guards[name]),
      input,
      ...this.addedGuards.list().map((guards) => guards[name]),
    ].filter((guard) => guard !== undefined);
  }

  /** Asks one guard after the other. `true` keeps the value, another value replaces it, nothing refuses. */
  private ask<Value extends object>(
    guards: readonly ((value: Value) => MaybePromise<Value | boolean | null | undefined>)[],
    value: Value,
  ): MaybePromise<Value | null> {
    // The flow may end while a guard makes up its mind.
    if (this.destroyRef.destroyed) return null;
    const [guard, ...others] = guards;
    if (!guard) return value;
    const answer = runInInjectionContext(this.injector, () => guard(value));
    return whenReady(answer, (accepted) =>
      accepted ? this.ask(others, accepted === true ? value : accepted) : null,
    ) as MaybePromise<Value | null>;
  }
}
