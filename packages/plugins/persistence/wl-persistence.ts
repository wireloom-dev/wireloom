import {
  DestroyRef,
  Directive,
  Injector,
  afterRenderEffect,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  signal,
  untracked,
} from '@angular/core';
import type { TransactionOrigin, Viewport } from '@wireloom/kernel';
import {
  injectFlow,
  injectFlowEvent,
  injectFlowRuntime,
  type FlowDocument,
  type Unregister,
} from '@wireloom/primitives';
import { changesDiagram } from './changes-diagram';
import { fromSnapshot, toSnapshot } from './convert-snapshot';
import type { FlowPersistence, RestoreOptions } from './flow-persistence';
import { localStorageAdapter } from './local-storage-adapter';
import { PersistenceError } from './persistence-error';
import { Persistences } from './persistences';
import type { SnapshotMigrations, StorageAdapter } from './snapshot';
import { WorkQueue, type Target } from './work-queue';

/** Somebody who never pauses is saved after so many delays all the same. */
const longest = 10;

const isPromise = (value: unknown): value is Promise<unknown> => value instanceof Promise;

/**
 * Saves the flow it is on and restores it: at the start it loads what is stored under its key, and from then on it
 * saves a moment after each change. Use it with `injectPersistence()`, or in the template with
 * `#persistence="wlPersistence"`.
 *
 * Inside `<wl-flow-provider>`, put it on the provider.
 *
 * @example
 * ```html
 * <wire-loom wlPersistence="my-diagram" [(nodes)]="nodes" [(edges)]="edges" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlPersistence], [wlFlow][wlPersistence], wl-flow-provider[wlPersistence]',
  exportAs: 'wlPersistence',
  host: { '(window:pagehide)': 'flush()', '(document:visibilitychange)': 'flush()' },
})
export class WlPersistence implements FlowPersistence {
  /** The key the flow is stored under. With another one the flow loads what is stored there. */
  readonly wlPersistence = input.required<string>();
  /**
   * Where to store it.
   *
   * @default localStorageAdapter()
   */
  readonly storageAdapter = input<StorageAdapter>(localStorageAdapter());
  /**
   * The version of the data of your application. Raise it when you change what is in your nodes and edges, and add a
   * migration.
   *
   * @default 1
   */
  readonly snapshotVersion = input(1, { transform: numberAttribute });
  /** How to bring snapshots of older versions to this one. */
  readonly snapshotMigrations = input<SnapshotMigrations>({});
  /**
   * Whether to load at the start and to save after each change. Without it, call `restore()` and `save()`.
   *
   * @default true
   */
  readonly autosave = input(true, { transform: booleanAttribute });
  /**
   * How many milliseconds without a change to wait before saving.
   *
   * @default 1000
   */
  readonly autosaveDelay = input(1000, { transform: numberAttribute });

  private readonly runtime = injectFlowRuntime();
  private readonly flow = injectFlow();
  private readonly injector = inject(Injector);
  private readonly queue = new WorkQueue();
  private readonly loadingState = signal(false);
  private readonly problem = signal<PersistenceError | undefined>(undefined);
  /** How many changes there were, and how many of them are stored. */
  private readonly changes = signal(0);
  private readonly stored = signal(0);

  /** Where the flow is stored, `undefined` on the server. */
  private target: Target | undefined;
  /** A save that waits for a pause, with the diagram as it was at the last change. */
  private waiting: { readonly since: number; readonly document: FlowDocument; readonly cancel: Unregister } | undefined;
  /** What is stored could not be read. It is not overwritten until somebody says so. */
  private isBlocked = false;
  private isRestoring = false;
  /** Counts the loads, because only the last one matters. */
  private loads = 0;

  /** Whether a snapshot is being loaded. */
  readonly loading = this.loadingState.asReadonly();
  /** Whether there are changes that are not stored yet. */
  readonly unsaved = computed(() => this.changes() !== this.stored());
  /** Why the last save, restore or removal did not work. */
  readonly error = this.problem.asReadonly();

  constructor() {
    const registered = inject(Persistences).of(this.runtime.commands);
    registered.set(this);
    injectFlowEvent('transaction', (transaction) => {
      if (this.isRestoring || !changesDiagram(transaction)) return;
      this.changes.update((count) => count + 1);
      if (this.autosave()) this.schedule();
    });
    // Runs in the browser only, and after the page has been hydrated with what the server has shown.
    afterRenderEffect(() => {
      const target = { key: this.wlPersistence(), adapter: this.storageAdapter() };
      const automatic = this.autosave();
      untracked(() => {
        this.follow(target, automatic);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.loads += 1;
      if (this.waiting) void this.store(this.waiting.document);
      this.queue.hurry();
      this.target = undefined;
      registered.update((current) => (current === this ? undefined : current));
    });
  }

  /** Saves the flow now, unless a snapshot is being loaded. Returns whether it is stored. */
  save(): Promise<boolean> {
    return untracked(() => {
      if (this.loadingState()) return Promise.resolve(false);
      this.isBlocked = false;
      return this.store(this.flow.toObject());
    });
  }

  /** Saves the flow after the delay of the autosave, for changes the flow does not know about. */
  saveSoon(): void {
    this.changes.update((count) => count + 1);
    untracked(() => {
      this.schedule();
    });
  }

  /** Replaces the flow by what is stored. Returns whether there was a snapshot and the flow shows it. */
  restore(options: RestoreOptions = {}): Promise<boolean> {
    return untracked(() => this.load('api', options));
  }

  /** Removes what is stored. Returns whether it is removed. */
  remove(): Promise<boolean> {
    const { target } = this;
    if (!target) return Promise.resolve(false);
    this.cancel();
    this.isBlocked = false;
    return this.queue.add(target, () => this.attempt(() => target.adapter.remove(target.key)));
  }

  /** Saves what waits for its time, because the page may be closed before that. */
  protected flush(): void {
    if (this.waiting) void this.store(this.flow.toObject());
    this.queue.hurry();
  }

  private follow(target: Target, automatic: boolean): void {
    const before = this.target;
    if (before?.key === target.key && before.adapter === target.adapter) return;
    // The application may have put another diagram into the flow already, so this saves the one from the last change.
    if (this.waiting) void this.store(this.waiting.document);
    this.target = target;
    this.isBlocked = false;
    this.loads += 1;
    this.loadingState.set(false);
    // What was changed before belongs to the other key.
    if (before) this.stored.set(this.changes());
    if (automatic) void this.load('remote', {});
  }

  private schedule(): void {
    if (!this.target || this.isBlocked || this.loadingState()) return;
    const { clock } = this.runtime;
    const now = clock.now();
    const delay = this.autosaveDelay();
    const since = this.waiting?.since ?? now;
    this.cancel();
    this.waiting = {
      since,
      document: this.flow.toObject(),
      cancel: clock.timeout(
        () => {
          // With what the application has written to its own arrays since.
          void this.store(this.flow.toObject());
        },
        Math.min(delay, Math.max(0, since + longest * delay - now)),
      ),
    };
  }

  private cancel(): void {
    this.waiting?.cancel();
    this.waiting = undefined;
  }

  private store(document: FlowDocument): Promise<boolean> {
    const { target } = this;
    if (!target) return Promise.resolve(false);
    this.cancel();
    const count = this.changes();
    const version = this.snapshotVersion();
    return this.queue.add(target, async () => {
      const result = await this.attempt(() => target.adapter.save(target.key, toSnapshot(document, version)));
      if (result && target === this.target) this.stored.set(count);
      return result;
    });
  }

  private async load(origin: TransactionOrigin, { viewport = true }: RestoreOptions): Promise<boolean> {
    const { target } = this;
    if (!target) return false;
    this.cancel();
    this.loads += 1;
    const turn = this.loads;
    const isLast = (): boolean => turn === this.loads;
    this.loadingState.set(true);
    const outcome = { found: false };
    const isRead = await this.attempt(async () => {
      const busy = this.queue.idle();
      if (busy) await busy;
      const loaded = target.adapter.load(target.key);
      // Without a wait when there is none, so that the diagram of the start is not painted first.
      const snapshot = isPromise(loaded) ? await loaded : loaded;
      if (!isLast() || snapshot === undefined || snapshot === null) return;
      this.show(fromSnapshot(snapshot, this.snapshotVersion(), this.snapshotMigrations()), origin, viewport);
      outcome.found = true;
    }, isLast);
    if (!isLast()) return false;
    this.loadingState.set(false);
    this.isBlocked = !isRead;
    if (outcome.found) this.stored.set(this.changes());
    else if (this.unsaved() && this.autosave()) this.schedule();
    return outcome.found;
  }

  /** Puts a document into the flow, all of it or nothing. */
  private show({ nodes, edges, viewport }: FlowDocument, origin: TransactionOrigin, withViewport: boolean): void {
    const { runtime } = this;
    this.isRestoring = true;
    try {
      runtime.transactions.transact(
        () => {
          runtime.nodes.setNodes(nodes);
          runtime.edges.setEdges(edges);
        },
        { origin, label: 'persistence.restore' },
      );
    } catch (cause) {
      throw new PersistenceError('invalid', 'The flow has refused the snapshot.', cause);
    } finally {
      this.isRestoring = false;
    }
    if (withViewport) this.move(viewport);
  }

  /** Shows a viewport, also when the flow has still to fit its first nodes into view. */
  private move(viewport: Viewport): void {
    const state = this.runtime.viewport;
    void state.setViewport(viewport);
    if (state.initialized()) return;
    const waiting = effect(
      () => {
        if (!state.initialized()) return;
        waiting.destroy();
        untracked(() => void state.setViewport(viewport));
      },
      { injector: this.injector },
    );
  }

  /**
   * Does something with the storage and keeps what goes wrong for the application, unless nobody waits for it any more.
   */
  private async attempt(work: () => void | Promise<void>, matters = (): boolean => true): Promise<boolean> {
    try {
      const result = work();
      if (isPromise(result)) await result;
      this.problem.set(undefined);
      return true;
    } catch (cause) {
      if (!matters()) return false;
      const error =
        cause instanceof PersistenceError
          ? cause
          : new PersistenceError('storage', `The storage does not work: ${String(cause)}`, cause);
      this.problem.set(error);
      this.runtime.diagnostics.report('persistence', error.message);
      return false;
    }
  }
}
