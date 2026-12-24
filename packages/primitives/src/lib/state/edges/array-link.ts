import {
  DestroyRef,
  Injector,
  assertNotInReactiveContext,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import type { Edge, EdgeChange } from '@wireloom/kernel';
import { FlowClock, FlowTransactions } from '../../contracts';
import type { ArrayBinding, ArraySource, Unregister } from '../../types';
import { injectLazy } from '../../utils/inject-lazy';
import { changeTo, differingFields } from './edge-changes';

/** The part of the state the link needs. */
export interface LinkedList {
  /** The edges now. */
  read(): readonly Edge[];
  /** Makes these the edges. */
  fill(edges: readonly Edge[]): void;
  /** Whether a draft is open, which no array may disturb. */
  drafting(): boolean;
}

/**
 * The arrays of the application: takes over what it passes and writes back what the flow changes.
 *
 * An array is known by its identity. The one that was written back comes in again with the next change
 * detection and is then nothing new.
 */
export class ArrayLink {
  private readonly transactions = injectLazy(FlowTransactions);
  private readonly clock = injectLazy(FlowClock);
  private readonly injector = inject(Injector);
  private readonly bindings = signal<readonly Binding[]>([]);
  /** The binding whose array fills the state. */
  private active: Binding | undefined;
  /** Whether the state has changes the application has not been given. */
  private unwritten = false;
  private cancelFrame: Unregister | undefined;
  /** The fields the live transactions have written, by edge. */
  private readonly liveFields = new Map<string, Set<string>>();

  /** Whether an array is connected. */
  readonly connected = computed(() => this.bindings().length > 0);

  constructor(private readonly list: LinkedList) {
    inject(DestroyRef).onDestroy(() => {
      this.reset();
    });
  }

  connect(source: ArraySource<Edge>): ArrayBinding {
    const binding: Binding = new Binding(source, (edges) => {
      if (this.list.drafting()) return false;
      this.active = binding;
      this.take(edges);
      return true;
    });
    this.bindings.update((bindings) => [...bindings, binding]);
    // For an array that is set without `ngOnChanges`, as with `model.set` through a view query.
    const following = effect(
      () => {
        source.value();
        untracked(() => {
          binding.sync();
        });
      },
      { injector: this.injector, manualCleanup: true },
    );
    return {
      sync: () => {
        binding.start();
      },
      destroy: () => {
        following.destroy();
        this.bindings.update((bindings) => bindings.filter((other) => other !== binding));
        if (this.active !== binding) return;
        this.active = undefined;
        this.reset();
        this.list.fill([]);
      },
    };
  }

  /**
   * Takes over arrays that have come in since, before a read or a write by a call. A `computed` and a
   * template must not write signals: they see the edges as they are, and change when the array is taken.
   */
  pull(): void {
    const pending = untracked(this.bindings).filter((binding) => binding.pending());
    if (pending.length === 0) return;
    try {
      assertNotInReactiveContext(ArrayLink);
    } catch {
      return;
    }
    for (const binding of pending) binding.sync();
  }

  /**
   * Plans the write-back after changes were applied: at once, or with the next frame while a live
   * transaction makes them.
   *
   * @param changes - what was applied; nothing when a live transaction has ended
   * @param before - the edges before
   */
  applied(changes: readonly EdgeChange[], before: readonly Edge[]): void {
    const transactions = this.transactions();
    const live = new Set(changes.flatMap(({ id }) => (transactions.isLive(id) ? [id] : [])));
    if (live.size > 0) this.noteFields(live, before);
    for (const id of this.liveFields.keys()) if (!transactions.isLive(id)) this.liveFields.delete(id);

    this.unwritten ||= this.list.read() !== before;
    if (live.size === 0) this.write();
    else if (this.unwritten) this.writeLater();
  }

  /** Forgets everything about the flow that ends. */
  reset(): void {
    this.cancelFrame?.();
    this.cancelFrame = undefined;
    this.unwritten = false;
    this.liveFields.clear();
  }

  private take(edges: readonly Edge[]): void {
    const next = this.withLiveFields(edges);
    this.list.fill(next);
    // What the application passes is what it has, except for the fields it was overruled in.
    this.unwritten = next.some((edge, index) => edge !== edges[index]);
    if (this.unwritten) this.writeLater();
  }

  private writeLater(): void {
    this.cancelFrame ??= this.clock().frame(() => {
      this.write();
    });
  }

  private write(): void {
    this.cancelFrame?.();
    this.cancelFrame = undefined;
    if (!this.unwritten) return;
    this.unwritten = false;
    // Read each time: the application may write to the flow while it hears of a change.
    for (const binding of untracked(this.bindings)) binding.write([...this.list.read()]);
  }

  private noteFields(live: ReadonlySet<string>, before: readonly Edge[]): void {
    const old = new Map(before.flatMap((edge) => (live.has(edge.id) ? [[edge.id, edge] as const] : [])));
    for (const edge of this.list.read()) {
      const known = old.get(edge.id);
      if (!known) continue;
      const { changed, gone } = differingFields(known, edge);
      const fields = this.liveFields.get(edge.id) ?? new Set();
      for (const field of [...Object.keys(changed), ...gone]) fields.add(field);
      this.liveFields.set(edge.id, fields);
    }
  }

  /** The edges of the application, with what live transactions have written to them. */
  private withLiveFields(edges: readonly Edge[]): readonly Edge[] {
    if (this.liveFields.size === 0) return [...edges];
    const current = new Map(this.list.read().map((edge) => [edge.id, edge]));
    return edges.map((edge) => {
      const fields = this.liveFields.get(edge.id);
      const shown = current.get(edge.id);
      if (!fields || !shown) return edge;
      const kept = Object.entries(shown).filter(([field]) => fields.has(field));
      const others = Object.entries(edge).filter(([field]) => !fields.has(field));
      const merged = Object.fromEntries([...others, ...kept]) as Edge;
      return changeTo(edge, merged) ? merged : edge;
    });
  }
}

/** One array and what is known about it. */
class Binding {
  /** The array that was last found, or written and not replaced since. */
  private seen: readonly Edge[] | undefined;
  private written: readonly Edge[] | undefined;
  /** Whether it is too late for an initial array. */
  private started = false;

  /**
   * @param source - the array
   * @param take - fills the state with a new array; `false` when it cannot now
   */
  constructor(
    private readonly source: ArraySource<Edge>,
    private readonly take: (edges: readonly Edge[]) => boolean,
  ) {}

  /** The inputs are there: takes over the array, or the initial one, which has no second chance. */
  start(): void {
    this.sync();
    this.started = true;
  }

  /** Whether there is an array to take over. */
  pending(): boolean {
    return this.next() !== undefined;
  }

  /** Takes over a new array. */
  sync(): void {
    const next = this.next();
    if (next && !this.take(next)) return;
    const value = untracked(this.source.value);
    if (next) this.written = undefined;
    if (next || value) this.started = true;
    this.seen = value;
  }

  write(edges: Edge[]): void {
    this.written = edges;
    this.source.write(edges);
  }

  private next(): readonly Edge[] | undefined {
    const value = untracked(this.source.value);
    if (value) return value === this.seen || value === this.written ? undefined : value;
    return this.started ? undefined : untracked(this.source.initial);
  }
}
