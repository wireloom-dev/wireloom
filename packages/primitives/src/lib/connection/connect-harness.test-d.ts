import { signal, type Injector, type Provider } from '@angular/core';
import type { CommittedTransaction, Edge, HandleType, Node, XYPosition } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import {
  ConnectionState,
  EdgesState,
  FlowClock,
  FlowCommands,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  HandleRegistry,
  InputPipeline,
  NodesState,
  ViewportState,
} from '../contracts';
import { SampleDriver, createFlowInjector, targetOf, testNode } from '../testing-internal';
import type { FlowOptionSource, FlowOptionValues, FlowTarget, HandleDescriptor } from '../types';

/*
 * What the specs of this directory share. It has no test in it: with this name it may use the test
 * helpers of the library, is type checked, and is neither run as a spec nor shipped or counted.
 */

export const at = (x: number, y: number): XYPosition => ({ x, y });

/** The pointer is over a handle. */
export const onHandle = (nodeId: string, type: HandleType, handleId: string | null = null): FlowTarget =>
  targetOf({ kind: 'handle', nodeId, handleId, type });

/** The centre of the handle of a `testNode` at this position. */
export const source = (x: number, y: number): XYPosition => at(x + 50, y + 39);
export const target = (x: number, y: number): XYPosition => at(x + 50, y + 1);

export const three = (): Node[] => [testNode('a', 0, 0), testNode('b', 200, 200), testNode('c', 400, 0)];

interface Setup {
  readonly nodes?: readonly Node[];
  readonly edges?: readonly Edge[];
  readonly options?: Partial<FlowOptionValues>;
  readonly handles?: Readonly<Record<string, Partial<HandleDescriptor>>>;
  readonly providers?: readonly Provider[];
  /** Whether the edges come from an array and not from the template. */
  readonly bound?: boolean;
}

/** A flow of 800 by 600 with the real states. The handles are registered as `wlHandle` does; change one with `a.source`. */
export function createConnectFlow(setup: Setup = {}) {
  const { nodes = three(), edges = [], options = {}, handles = {}, providers = [], bound = true } = setup;
  const clock = new ManualClock();
  const injector: Injector = createFlowInjector({ provide: FlowClock, useValue: clock }, ...providers);
  const source: FlowOptionSource = Object.fromEntries(
    Object.entries(options).map(([name, value]) => [name, signal(value)]),
  );
  injector.get(FlowOptions).connect(source);
  const own = { nodes: signal(nodes), edges: signal(edges) };
  const none = signal(undefined);
  injector
    .get(NodesState)
    .connectArray({
      value: own.nodes,
      initial: none,
      write: (next) => {
        own.nodes.set(next);
      },
    })
    .sync();
  if (bound) {
    injector
      .get(EdgesState)
      .connectArray({
        value: own.edges,
        initial: none,
        write: (next) => {
          own.edges.set(next);
        },
      })
      .sync();
  }
  const viewport = injector.get(ViewportState);
  viewport.setSize({ width: 800, height: 600 });

  const registry = injector.get(HandleRegistry);
  for (const { id } of nodes) {
    for (const type of ['source', 'target'] as const) {
      registry.register({
        nodeId: id,
        id: null,
        type,
        element: document.createElement('i'),
        position: () => (type === 'source' ? 'bottom' : 'top'),
        connectable: () => true,
        connectableStart: () => true,
        connectableEnd: () => true,
        isValidConnection: () => undefined,
        ...handles[`${id}.${type}`],
      });
    }
  }

  const pipeline = injector.get(InputPipeline);
  const events = injector.get(FlowEvents);
  const log: { readonly name: string; readonly event: object }[] = [];
  for (const name of [
    ...(['connect', 'connectStart', 'connectEnd', 'clickConnectStart', 'clickConnectEnd'] as const),
    ...(['reconnect', 'reconnectStart', 'reconnectEnd'] as const),
  ] as const) {
    events.on(name, (event) => log.push({ name, event }));
  }
  const committed: CommittedTransaction[] = [];
  events.on('transaction', (transaction) => committed.push(transaction));
  const driver = new SampleDriver(pipeline, clock);
  return {
    injector,
    clock,
    own,
    viewport,
    pipeline,
    events,
    committed,
    driver,
    state: injector.get(ConnectionState),
    commands: injector.get(FlowCommands),
    transactions: injector.get(FlowTransactions),
    /** The names of the events so far, and forgets them. */
    names: () => log.splice(0).map(({ name }) => name),
    /** The last event with a name. */
    last: (name: string) => log.filter((entry) => entry.name === name).at(-1)?.event,
    /** Where edges go, as `a>b`. */
    connected: () => own.edges().map((edge) => `${edge.source}>${edge.target}`),
    /** Presses and releases on a handle without moving. */
    click: (nodeId: string, type: HandleType) => {
      driver.down(at(0, 0), onHandle(nodeId, type));
      driver.up();
    },
  };
}
