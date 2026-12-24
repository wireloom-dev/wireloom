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
import { FlowClock, FlowTransactions, type EdgesState } from '../../contracts';
import type { ArrayBinding, ArraySource, Unregister } from '../../types';
import { injectLazy } from '../../utils/inject-lazy';
import { WriteBack } from '../../utils/write-back';
import { applied, changeTo, differingFields } from './edge-changes';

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
  private readonly arrays = inject(WriteBack);
  private readonly injector = inject(Injector);
  private readonly bindings = signal<readonly Binding[]>([]);
  /** Another object when an array may have come in. Every read asks, so it has to cost one signal. */
  private readonly offers = computed(() => this.bindings().map((binding) => binding.offer()));
  /** The {@link offers} that hold nothing new. */
  private settled: unknown;
  /** The binding whose array fills the state. */
  private active: Binding | undefined;
  /** What was changed and the application has not been given. An array that comes in gets it on top. */
  private unwritten: Parameters<EdgesState['apply']>[] = [];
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
    const unbind = this.arrays.bind(source);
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
        unbind();
        this.bindings.update((bindings) => bindings.filter((other) => other !== binding));
        if (this.active !== binding) return;
        this.active = undefined;
        this.reset();
        this.list.fill([]);
      },
    };
  }

  /** Lets the application's array come in, before a write that is made from the edges as they are. */
  arrive(): void {
    this.arrays.arrive();
    this.pull();
  }

  /**
   * Takes over arrays that have come in since, before a read or a write by a call. A `computed` and a
   * template must not write signals: they see the edges as they are, and change when the array is taken.
   */
  pull(): void {
    if (this.list.drafting()) return;
    const offers = untracked(this.offers);
    if (offers === this.settled) return;
    const pending = untracked(this.bindings).filter((binding) => binding.pending());
    if (pending.length > 0) {
      try {
        assertNotInReactiveContext(ArrayLink);
      } catch {
        return;
      }
      for (const binding of pending) binding.sync();
    }
    this.settled = offers;
  }

  /**
   * Plans the write-back after changes were applied: at once, or with the next frame while a live
   * transaction makes them.
   *
   * @param changes - what was applied; nothing when a live transaction has ended
   * @param before - the edges before
   * @param order - the order the edges were brought in
   */
  applied(changes: readonly EdgeChange[], before: readonly Edge[], order?: readonly string[]): void {
    const transactions = this.transactions();
    const live = new Set(changes.flatMap(({ id }) => (transactions.isLive(id) ? [id] : [])));
    if (live.size > 0) this.noteFields(live, before);
    for (const id of this.liveFields.keys()) if (!transactions.isLive(id)) this.liveFields.delete(id);

    // The fields of a live transaction are held anyway.
    if (this.list.read() !== before) this.unwritten.push(live.size > 0 ? [[]] : [changes, order]);
    if (live.size === 0) this.arrays.write(this.write);
    else if (this.unwritten.length > 0) this.writeLater();
  }

  /** Forgets everything about the flow that ends. */
  reset(): void {
    this.cancelFrame?.();
    this.cancelFrame = undefined;
    this.unwritten = [];
    this.liveFields.clear();
  }

  private take(edges: readonly Edge[]): void {
    const next = this.withLiveFields(edges);
    this.list.fill(this.unwritten.reduce((list, [changes, order]) => applied(list, changes, order), next));
    // What the application passes is what it has, except for the fields it was overruled in.
    if (next.every((edge, index) => edge === edges[index])) return;
    this.unwritten.push([[]]);
    this.writeLater();
  }

  private writeLater(): void {
    this.cancelFrame ??= this.clock().frame(() => {
      this.arrays.write(this.write);
    });
  }

  private readonly write = (): void => {
    this.cancelFrame?.();
    this.cancelFrame = undefined;
    if (this.unwritten.length === 0) return;
    this.unwritten = [];
    // Read each time: the application may write to the flow while it hears of a change.
    for (const binding of untracked(this.bindings)) binding.write([...this.list.read()]);
  };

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

  /** What there is to look at. Reads signals. */
  offer(): readonly Edge[] | undefined {
    return this.source.value() ?? this.source.initial();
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
