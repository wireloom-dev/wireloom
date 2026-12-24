import { computed, signal, type Signal } from '@angular/core';
import type { Edge } from '@wireloom/kernel';
import type { EntitySource, Unregister } from '../../types';
import { ConnectionIndex } from './connection-index';
import { sameItems } from '../../utils/equality';
import { sameEnds } from './same';

interface Resolved {
  /** The source of each id, in the order they were attached. */
  readonly sources: ReadonlyMap<string, EntitySource<Edge>>;
  /** Ids somebody else has already. */
  readonly rejected: readonly string[];
}

const nothing: Resolved = { sources: new Map(), rejected: [] };

/**
 * The edges of the directives in a template. They change when the application writes its signals, which
 * no write path sees, so everything about them is computed from the sources.
 *
 * The array comes first and then the first source of an id. When that one goes, the next takes over.
 */
export class DeclaredEdges {
  private readonly attached = signal<readonly EntitySource<Edge>[]>([]);
  private readonly hidden = signal(false);

  private readonly resolved = computed(
    (): Resolved => {
      const attached = this.attached();
      if (attached.length === 0 || this.hidden()) return nothing;
      const taken = new Set(this.taken());
      const sources = new Map<string, EntitySource<Edge>>();
      const rejected: string[] = [];
      for (const source of attached) {
        const { id } = source.read();
        if (taken.has(id)) rejected.push(id);
        else sources.set(id, source);
        taken.add(id);
      }
      return { sources, rejected };
    },
    {
      equal: (a, b) =>
        sameItems([...a.sources.keys()], [...b.sources.keys()]) &&
        sameItems([...a.sources.values()], [...b.sources.values()]) &&
        sameItems(a.rejected, b.rejected),
    },
  );

  /** The ids, in the order the edges were attached. */
  readonly ids = computed((): readonly string[] => [...this.resolved().sources.keys()], { equal: sameItems });
  /** Ids with a second source, which is ignored. */
  readonly rejected = computed(() => this.resolved().rejected);
  /** The edges. */
  readonly edges = computed(
    (): readonly Edge[] => Array.from(this.resolved().sources.values(), (source) => source.read()),
    { equal: sameItems },
  );
  /** The edges, for readers of `id` and the ends only: it does not change with the other fields. */
  readonly connecting = computed(() => this.edges(), {
    equal: (a, b) => sameItems(a, b, (one, other) => one.id === other.id && sameEnds(one, other)),
  });
  /** Which edges are at which node. */
  readonly index = computed(() => {
    const index = new ConnectionIndex();
    for (const edge of this.connecting()) index.write(undefined, edge);
    return index;
  });

  /** @param taken - the ids that are not free */
  constructor(private readonly taken: Signal<readonly string[]>) {}

  /** Adds a source. */
  attach(source: EntitySource<Edge>): Unregister {
    // An object of its own, so that a source attached twice is ended once at a time.
    const entry: EntitySource<Edge> = {
      read: source.read,
      write: (next) => {
        source.write(next);
      },
    };
    this.attached.update((attached) => [...attached, entry]);
    return () => {
      this.attached.update((attached) => attached.filter((other) => other !== entry));
    };
  }

  /** One edge. Follows that edge, not the others. */
  edge(id: string): Edge | undefined {
    return this.source(id)?.read();
  }

  /** Where to write an edge. */
  source(id: string): EntitySource<Edge> | undefined {
    return this.resolved().sources.get(id);
  }

  /** Hides the edges during a draft, which keeps all edges in one list. */
  hide(hidden: boolean): void {
    this.hidden.set(hidden);
  }
}
