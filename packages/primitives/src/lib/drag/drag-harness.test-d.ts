import { computed, signal, type Injector, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CommittedTransaction, Edge, Node, XYPosition } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import {
  EdgesState,
  FlowClock,
  FlowEvents,
  FlowOptions,
  InputPipeline,
  Keymap,
  NodesState,
  ViewportState,
} from '../contracts';
import { SampleDriver, createFlowInjector, fake, targetOf } from '../testing-internal';
import type { ActivationKey, FlowEventMap, FlowOptionValues, FlowTarget, PointerSample } from '../types';

/*
 * What the specs of this directory share: a flow with everything real but the browser, the time and the
 * keys. With this name it may use the test helpers, is type checked, and is neither run nor shipped.
 */

const dragEvents = [
  'nodeDragStart',
  'nodeDrag',
  'nodeDragStop',
  'selectionDragStart',
  'selectionDrag',
  'selectionDragStop',
] as const;
type DragEventName = (typeof dragEvents)[number];

export const at = (x: number, y: number): XYPosition => ({ x, y });
export const onNode = (id: string, more: Parameters<typeof targetOf>[1] = {}): FlowTarget =>
  targetOf({ kind: 'node', id }, { boundaries: ['nopan'], ...more });
export const onBox = targetOf({ kind: 'nodes-selection' }, { boundaries: ['nopan'] });
/** A finger. The first one is the primary pointer. */
export const finger = (id: number): Partial<PointerSample> => ({
  pointerId: 10 + id,
  pointerType: 'touch',
  isPrimary: id === 0,
});

export interface Setup {
  readonly nodes: readonly Node[];
  readonly edges?: readonly Edge[];
  readonly options?: Partial<FlowOptionValues>;
  readonly providers?: readonly Provider[];
}

/** A flow whose application binds `[(nodes)]` and `[(edges)]`. */
export function createDragFlow({ nodes, edges = [], options = {}, providers = [] }: Setup) {
  const clock = new ManualClock();
  const keys = signal<readonly ActivationKey[]>([]);
  const injector: Injector = createFlowInjector(
    { provide: FlowClock, useValue: clock },
    { provide: Keymap, useValue: fake(Keymap, { isActive: (key) => computed(() => keys().includes(key)) }) },
    ...providers,
  );
  const set = Object.fromEntries(Object.entries(options).map(([name, value]) => [name, signal<unknown>(value)]));
  injector.get(FlowOptions).connect(set);

  const array = signal<readonly Node[]>(nodes);
  const written: Node[][] = [];
  const state = injector.get(NodesState);
  state
    .connectArray({
      value: array,
      initial: signal(undefined),
      write: (next) => {
        written.push(next);
        array.set(next);
      },
    })
    .sync();
  // As after the first render: a drag needs the measured size.
  state.setMeasurements(nodes.map(({ id, width = 100, height = 40 }) => ({ id, dimensions: { width, height } })));

  const edgeArray = signal<readonly Edge[]>(edges);
  const edgesState = injector.get(EdgesState);
  edgesState
    .connectArray({
      value: edgeArray,
      initial: signal(undefined),
      write: (next) => {
        edgeArray.set(next);
      },
    })
    .sync();

  const viewport = injector.get(ViewportState);
  viewport.setSize({ width: 800, height: 600 });

  const events = injector.get(FlowEvents);
  const log: DragEventName[] = [];
  const payloads: FlowEventMap[DragEventName][] = [];
  for (const name of dragEvents) {
    events.on(name, (payload) => {
      log.push(name);
      payloads.push(payload);
    });
  }
  const committed: CommittedTransaction[] = [];
  events.on('transaction', (transaction) => committed.push(transaction));

  const pipeline = injector.get(InputPipeline);
  return {
    injector,
    clock,
    keys,
    state,
    edges: edgesState,
    viewport,
    events,
    /** One frame of the browser: what waits for it, and then the effects. */
    frame: (): void => {
      clock.tick();
      TestBed.tick();
    },
    /** The names of the drag events, in order. */
    log,
    payloads,
    committed,
    /** Every array the flow has written back. */
    written,
    array,
    pipeline,
    driver: new SampleDriver(pipeline, clock),
    position: (id: string) => state.node(id)?.position,
    selected: () => [...state.selectedIds()],
  };
}
