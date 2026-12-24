import { signal, type Injector, type Provider, type WritableSignal } from '@angular/core';
import { GridIndex, type Edge, type Node, type SpatialEntry, type SpatialIndex } from '@wireloom/kernel';
import { EdgesState, FlowClock, FlowOptions, FlowTransactions, NodesState, ViewportState } from '../contracts';
import { SpatialService } from '../contracts';
import { FakeClock, FakeViewportState, createFlowInjector } from '../testing-internal';
import { SPATIAL_INDEX_FACTORY } from '../tokens';
import type { FlowOptionSource, SpatialIndexFactory } from '../types';

/*
 * What the specs of this directory share. It has no test in it: with this name it may use the test
 * helpers of the library, is type checked, and is neither run as a spec nor shipped or counted.
 */

/** A flow with the real states and the real write path around the spatial service. */
export interface SpatialHarness {
  readonly injector: Injector;
  readonly spatial: SpatialService;
  readonly nodes: NodesState;
  readonly edges: EdgesState;
  readonly transactions: FlowTransactions;
  readonly viewport: FakeViewportState;
  readonly clock: FakeClock;
  /** What the application binds. */
  readonly own: { readonly nodes: WritableSignal<readonly Node[]>; readonly edges: WritableSignal<readonly Edge[]> };
}

/** The visible part is 800 by 600 at first. */
export function createSpatial(
  nodes: readonly Node[] = [],
  edges: readonly Edge[] = [],
  options: FlowOptionSource = {},
  ...providers: readonly Provider[]
): SpatialHarness {
  const clock = new FakeClock();
  const viewport = new FakeViewportState();
  const injector = createFlowInjector(
    { provide: FlowClock, useValue: clock },
    { provide: ViewportState, useValue: viewport },
    ...providers,
  );
  injector.get(FlowOptions).connect(options);
  const own = { nodes: signal(nodes), edges: signal(edges) };
  const state = { nodes: injector.get(NodesState), edges: injector.get(EdgesState) };
  const none = signal(undefined);
  state.nodes
    .connectArray({
      value: own.nodes,
      initial: none,
      write: (next) => {
        own.nodes.set(next);
      },
    })
    .sync();
  state.edges
    .connectArray({
      value: own.edges,
      initial: none,
      write: (next) => {
        own.edges.set(next);
      },
    })
    .sync();
  const spatial = injector.get(SpatialService);
  return { ...state, injector, spatial, transactions: injector.get(FlowTransactions), viewport, clock, own };
}

/** Makes grids that count what is written to them, by the order they are made in. */
export class CountedIndexes {
  /** The ids each index was given an entry of, since the last call of {@link CountedIndexes.take}. */
  private written: string[][] = [];
  private loads = 0;

  /** How many indexes there are. */
  get made(): number {
    return this.written.length;
  }

  readonly factory: SpatialIndexFactory = <Value>(): SpatialIndex<Value> => {
    const position = this.written.push([]) - 1;
    const index = new GridIndex<Value>();
    const note = ({ id }: SpatialEntry<Value>): void => {
      this.written[position]?.push(id);
    };
    const load = index.load.bind(index);
    const update = index.update.bind(index);
    let loading = false;
    return Object.assign(index, {
      load: (entries: Iterable<SpatialEntry<Value>>) => {
        this.loads += 1;
        loading = true;
        load(entries);
        loading = false;
      },
      // `load` of the grid comes here too.
      update: (entry: SpatialEntry<Value>) => {
        if (!loading) note(entry);
        update(entry);
      },
    });
  };

  /** For {@link createSpatial} or an application. */
  readonly provider: Provider = { provide: SPATIAL_INDEX_FACTORY, useValue: this.factory };

  /** What single entries were written, by index, and how often an index was filled as a whole. */
  take(): { written: string[][]; loads: number } {
    const taken = { written: this.written, loads: this.loads };
    this.written = this.written.map(() => []);
    this.loads = 0;
    return taken;
  }
}
