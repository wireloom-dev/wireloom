import type {
  CommittedTransaction,
  Connection,
  Edge,
  Transaction,
  TransactionChanges,
  TransactionMeta,
} from '@wireloom/kernel';
import type { ChangeInterceptor, FlowElements, FlowGuards, MaybePromise, Unregister } from '../types';

/** A transaction that is still running: a drag, a resize, a selection rectangle. */
export interface LiveTransaction {
  /** What the transaction is about. `live` is true. */
  readonly meta: TransactionMeta;
  /**
   * Applies one step. It goes through the interceptors and the changesets like any other write.
   *
   * @param changes - the changes since the last step
   * @returns the step as it was applied, or `undefined` when nothing was left or the flow is controlled
   */
  update(changes: Partial<TransactionChanges>): Transaction | undefined;
  /**
   * Ends the transaction. The committed transaction has the last value of everything it changed and
   * one inverse for the whole of it.
   *
   * @returns the committed transaction, or `undefined` when nothing changed
   */
  commit(): CommittedTransaction | undefined;
  /**
   * Ends the transaction and takes back every step. The application is told with a changeset and
   * `transactionFrame`; interceptors are not asked, and what a handler changes in the changeset has
   * no effect outside `controlled`.
   */
  rollback(): void;
}

/**
 * The write path. Nodes and edges change here and nowhere else.
 *
 * The order for each write: interceptors, then `(nodeChanges)` and `(edgeChanges)` with a changeset
 * the handler may rewrite, then the state applies what is left, then the inverse is known, then
 * the channel `transaction`. A write with nothing left ends without an event.
 *
 * - **Invariant.** A write that throws in an interceptor has changed nothing. An error of a handler
 *   is reported (see `FlowEvents`), and the write goes on with the changeset as the handler left it.
 *   `transact` inside `transact` joins the outer one; the meta of the outer one holds.
 * - **Controlled flows.** The changesets are emitted and nothing is applied: a read after the write
 *   returns what the application has set, never what was only emitted. Every write is emitted as
 *   the smallest change that says it, so consecutive writes add up when the application applies
 *   them in order. Inside `transact`, reads see the writes before them in every state mode; a
 *   write that is computed from the state belongs there. Changes to the order are not part of a
 *   changeset, so a controlled application orders its own array.
 * - **Updates.** Synchronous. When a method returns, every signal of the state has its new value.
 *   Never write in a `computed` or while a template runs.
 * - **Server.** The same as in the browser.
 */
export abstract class FlowTransactions {
  /**
   * Groups the writes of a function into one transaction.
   *
   * @param fn - writes to the flow, synchronously
   * @param meta - the origin (`api` by default) and a label
   * @returns what `fn` returns
   */
  abstract transact<Result>(fn: () => Result, meta?: Partial<TransactionMeta>): Result;

  /**
   * Writes changes as one transaction, or adds them to the transaction that is open.
   *
   * @param changes - the changes
   * @param meta - the origin (`api` by default), a label and the gesture
   * @returns the committed transaction, or `undefined` when nothing was left, the flow is
   *   controlled, or a transaction is open
   */
  abstract commit(
    changes: Partial<TransactionChanges>,
    meta?: Partial<TransactionMeta>,
  ): CommittedTransaction | undefined;

  /**
   * The meta of the transaction that is open around the caller, or `undefined` outside of one.
   *
   * It is for work that writes later, behind an asynchronous guard: read it before the first wait
   * and commit with it, so the write keeps the origin of the command or tool that asked for it.
   */
  abstract openMeta(): TransactionMeta | undefined;

  /**
   * Starts a live transaction. Several may run at once, on different elements.
   *
   * @param meta - the origin (`user` by default), a label and the gesture
   */
  abstract begin(meta: Partial<TransactionMeta>): LiveTransaction;

  /**
   * Whether a live transaction is changing an element now. An array the application passes
   * meanwhile does not overwrite the fields the transaction has written.
   *
   * @param id - a node or an edge
   */
  abstract isLive(id: string): boolean;

  /**
   * Adds an interceptor behind the ones of `withChangeInterceptors()`.
   *
   * @param interceptor - sees every write from now on
   */
  abstract intercept(interceptor: ChangeInterceptor): Unregister;

  /**
   * Adds guards to the ones of the inputs and `withGuards()`.
   *
   * @param guards - functions that have to agree from now on
   */
  abstract guard(guards: FlowGuards): Unregister;

  /**
   * Asks every `canConnect` guard. The checks of the kernel (the handles exist, they are
   * connectable, the connection mode) come before this and are not repeated here.
   *
   * @param connection - the connection the user is about to make, or an edge
   */
  abstract canConnect(connection: Connection | Edge): boolean;

  /**
   * Asks the `beforeConnect` guards one after the other; each sees what the one before returned.
   *
   * The answer comes at once unless a guard is asynchronous. The state may have changed when it
   * comes later, so look at it again before writing.
   *
   * @param connection - the connection
   * @returns what to add, or `null` when a guard refused
   */
  abstract beforeConnect(connection: Connection): MaybePromise<Edge | Connection | null>;

  /**
   * Asks the `beforeReconnect` guards, as {@link FlowTransactions.beforeConnect} does.
   *
   * @param newEdge - the edge as it would be
   * @param oldEdge - the edge as it is
   * @returns the edge to use, or `null` when a guard refused
   */
  abstract beforeReconnect(newEdge: Edge, oldEdge: Edge): MaybePromise<Edge | null>;

  /**
   * Asks the `beforeDelete` guards, as {@link FlowTransactions.beforeConnect} does.
   *
   * @param elements - what would be deleted
   * @returns what to delete, or `null` when a guard refused
   */
  abstract beforeDelete(elements: FlowElements): MaybePromise<FlowElements | null>;
}
