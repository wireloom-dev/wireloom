import { PLATFORM_ID, computed, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ConnectionMode,
  MarkerType,
  type CommittedTransaction,
  type Edge,
  type EdgeChange,
  type NodeConnection,
  type NodeGeometry,
  type NodeHandleBounds,
} from '@wireloom/kernel';
import {
  EdgesState,
  FlowClock,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  NodesState,
  type NodeMeasurement,
} from '../../contracts';
import {
  FakeClock,
  FakeNodesState,
  chainEdges,
  createFlowInjector,
  describeEdgesState,
  gridNodes,
  testNode,
} from '../../testing-internal';
import type { FlowErrorEvent, FlowOptionSource } from '../../types';
import { noop } from '../../utils/noop';
import { shallowEqual } from '../../utils/shallow-equal';
import { DefaultEdgesState } from './default-edges-state';

/** Values that keep their identity until their content changes, one signal per node, as the contract asks. */
class KeyedNodes extends FakeNodesState {
  /** Who asked for a geometry, by node. */
  asked: string[] = [];
  private readonly geometries = new Map<string, Signal<NodeGeometry | undefined>>();
  private readonly bounds = new Map<string, Signal<NodeHandleBounds | undefined>>();

  override geometry(id: string): NodeGeometry | undefined {
    this.asked.push(id);
    return keyed(this.geometries, id, () => super.geometry(id));
  }
  override handles(id: string): NodeHandleBounds | undefined {
    return keyed(this.bounds, id, () => super.handles(id));
  }
  /** The nodes somebody asked about since the last call, each once. */
  takeAsked(): string[] {
    const asked = [...new Set(this.asked)].sort();
    this.asked = [];
    return asked;
  }
}

function keyed<T>(signals: Map<string, Signal<T>>, id: string, read: () => T): T {
  let value = signals.get(id);
  if (!value) {
    value = computed(read, { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
    signals.set(id, value);
  }
  return value();
}

/** A flow of nodes in a row, connected one after the other, and an array the edges are written to. */
function setup({ count = 4, options = {} }: { count?: number; options?: FlowOptionSource } = {}) {
  const clock = new FakeClock();
  const injector = createFlowInjector(
    { provide: NodesState, useClass: KeyedNodes },
    { provide: FlowClock, useValue: clock },
  );
  injector.get(FlowOptions).connect(options);
  const nodes = injector.get(NodesState);
  const edges = injector.get(EdgesState);
  if (!(nodes instanceof KeyedNodes && edges instanceof DefaultEdgesState)) throw new Error('Another state.');
  const transactions = injector.get(FlowTransactions);
  const events = injector.get(FlowEvents);
  const list = gridNodes(count);
  nodes.setNodes(list);
  const written: Edge[][] = [];
  edges
    .connectArray({
      value: signal(undefined),
      initial: signal(chainEdges(list)),
      write: (next) => written.push(next),
    })
    .sync();
  const errors: FlowErrorEvent[] = [];
  events.on('flowError', (error) => errors.push(error));
  // A second listener: the console is for flows without one.
  events.on('flowError', noop);
  const committed: CommittedTransaction[] = [];
  events.on('transaction', (transaction) => committed.push(transaction));
  const changes: EdgeChange[][] = [];
  events.on('edgeChanges', (changeset) => changes.push(changeset.toArray()));
  return { clock, nodes, edges, transactions, events, written, errors, committed, changes };
}

const select = (id: string, selected = true): EdgeChange => ({ id, type: 'select', selected });
const ids = (connections: readonly NodeConnection[]) => connections.map(({ edgeId }) => edgeId);

/** Counts how often a value is worked out again. */
function counted<T>(read: () => T): { value: Signal<T>; runs: () => number } {
  let runs = 0;
  const value = computed(() => {
    runs += 1;
    return read();
  });
  return {
    value,
    runs: () => {
      value();
      const count = runs;
      runs = 0;
      return count;
    },
  };
}

describeEdgesState('DefaultEdgesState', () => {
  const injector = createFlowInjector({ provide: NodesState, useClass: FakeNodesState });
  // Without an array the edges are the ones of the directives, and `setEdges` only tells the application.
  injector
    .get(EdgesState)
    .connectArray({ value: signal(undefined), initial: signal([]), write: noop })
    .sync();
  return injector;
});

describe('the end points of an edge', () => {
  it('are worked out again for the edges of the node that moved, and for no other edge', () => {
    const { nodes, edges } = setup({ count: 100 });
    const readers = edges.ids().map((id) => ({ id, ...counted(() => edges.endpoints(id)) }));
    const ran = () => readers.filter(({ runs }) => runs() > 0).map(({ id }) => id);
    expect(ran()).toHaveLength(99);
    nodes.takeAsked();
    nodes.updateNode('n50', { position: { x: 1, y: 2 } });
    expect(ran()).toEqual(['e49', 'e50']);
    // Only the two edges looked at their nodes.
    expect(nodes.takeAsked()).toEqual(['n49', 'n50', 'n51']);
  });

  it('keep their identity when something else about the edge changes', () => {
    const { edges, nodes } = setup();
    const before = edges.endpoints('e0');
    const reader = counted(() => edges.endpoints('e0'));
    reader.runs();
    edges.updateEdge('e0', { selected: true, label: 'new' });
    expect(reader.runs()).toBe(0);
    expect(edges.endpoints('e0')).toBe(before);
    nodes.setMeasurements([measured('n0', 10)]);
    expect(edges.endpoints('e0')).not.toEqual(before);
  });

  it('are not there while a node is hidden, and that is no problem to report', () => {
    const { clock, nodes, edges, errors } = setup();
    const reader = counted(() => edges.endpoints('e0'));
    const before = reader.value();
    reader.runs();
    nodes.updateNode('n0', { hidden: true });
    expect(reader.value()).toBeUndefined();
    clock.advance(1000);
    expect(errors).toEqual([]);
    nodes.updateNode('n0', { hidden: false });
    expect(reader.value()).toEqual(before);
    reader.runs();
    nodes.updateNode('n0', { selected: true });
    expect(reader.runs()).toBe(0);
  });

  it('are not worked out for an edge nobody reads', () => {
    const { nodes, edges } = setup();
    nodes.takeAsked();
    edges.setEdges((list) => list.map((edge) => ({ ...edge, animated: true })));
    nodes.updateNode('n1', { position: { x: 1, y: 2 } });
    expect(nodes.takeAsked()).toEqual([]);
  });

  it('follow an edge that goes and comes again', () => {
    const { edges } = setup();
    const reader = computed(() => edges.endpoints('e0'));
    const edge: Edge = { id: 'e0', source: 'n0', target: 'n1' };
    const before = reader();
    edges.setEdges((list) => list.slice(1));
    expect(reader()).toBeUndefined();
    edges.addEdges(edge);
    expect(reader()).toEqual(before);
  });

  it('may be at a source handle in loose mode', () => {
    const connectionMode = signal<ConnectionMode>(ConnectionMode.Strict);
    const { edges, nodes } = setup({ options: { connectionMode } });
    const { handles = [] } = nodes.node('n1') ?? {};
    nodes.updateNode('n1', { handles: handles.filter(({ type }) => type === 'source') });
    expect(edges.endpoints('e0')).toBeUndefined();
    edges.takeChangedIds();
    const epoch = edges.geometryEpoch();
    connectionMode.set(ConnectionMode.Loose);
    expect(edges.endpoints('e0')).toBeDefined();
    expect(edges.geometryEpoch()).toBeGreaterThan(epoch);
    expect(edges.takeChangedIds()).toEqual(['e0', 'e1', 'e2']);
  });
});

/** A measurement with the handles at another place than declared. */
const measured = (id: string, x: number): NodeMeasurement => ({
  id,
  dimensions: { width: 100, height: 40 },
  handles: {
    source: [{ nodeId: id, type: 'source', position: 'bottom', x, y: 38, width: 2, height: 2 }],
    target: [{ nodeId: id, type: 'target', position: 'top', x, y: 0, width: 2, height: 2 }],
  },
});

describe('takeChangedIds', () => {
  it('names the edges at the nodes that changed, without the help of the caller', () => {
    const { nodes, edges } = setup({ count: 100 });
    expect(edges.takeChangedIds()).toHaveLength(99);
    expect(edges.takeChangedIds()).toEqual([]);
    const epoch = edges.geometryEpoch();
    nodes.updateNode('n50', { position: { x: 1, y: 2 } });
    expect(edges.geometryEpoch()).toBeGreaterThan(epoch);
    expect(edges.takeChangedIds()).toEqual(['e49', 'e50']);
    nodes.setMeasurements([measured('n0', 10)]);
    expect(edges.takeChangedIds()).toEqual(['e0']);
    nodes.updateNode('n7', { data: { label: 'only this' } });
    expect(edges.takeChangedIds()).toEqual([]);
  });

  it('looks at no other node when it is told which ones changed', () => {
    const { nodes, edges } = setup({ count: 100 });
    edges.takeChangedIds([]);
    nodes.takeChangedIds();
    nodes.updateNode('n50', { position: { x: 1, y: 2 } });
    nodes.takeAsked();
    expect(edges.takeChangedIds(nodes.takeChangedIds())).toEqual(['e49', 'e50']);
    expect(nodes.takeAsked()).toEqual([]);
  });

  it('names edges that came, went or were connected elsewhere, and no others', () => {
    const { edges } = setup();
    edges.takeChangedIds();
    const epoch = edges.geometryEpoch();
    edges.updateEdge('e0', { selected: true, sourceHandle: null });
    expect(edges.takeChangedIds()).toEqual([]);
    expect(edges.geometryEpoch()).toBe(epoch);
    edges.setEdges((list) => [...list.slice(1), { id: 'new', source: 'n0', target: 'n3' }]);
    edges.updateEdge('e1', { target: 'n3' });
    expect([...edges.takeChangedIds()].sort()).toEqual(['e0', 'e1', 'new']);
    expect(edges.geometryEpoch()).toBeGreaterThan(epoch);
  });
});

describe('default edge options', () => {
  it('fill in what an edge does not say, and leave the edge of the application alone', () => {
    const defaultEdgeOptions = signal<{ type?: string; animated?: boolean }>({ type: 'step', animated: true });
    const { edges } = setup({ options: { defaultEdgeOptions } });
    const own = { id: 'own', source: 'n0', target: 'n2', type: 'straight' };
    edges.addEdges(own);
    expect(edges.edge('own')).toEqual({ ...own, animated: true });
    expect(edges.edge('own')).toBe(edges.edge('own'));
    expect(edges.edge('e0')).toMatchObject({ type: 'step', animated: true });
    expect(edges.list().find(({ id }) => id === 'own')).toEqual(own);
    expect(own).not.toHaveProperty('animated');

    const read = computed(() => edges.edge('e0')?.type);
    expect(read()).toBe('step');
    defaultEdgeOptions.set({ type: 'smoothstep' });
    expect(read()).toBe('smoothstep');
    defaultEdgeOptions.set({});
    expect(edges.edge('own')).toEqual(own);
    expect(read()).toBeUndefined();
  });

  it('do not reach the application with an update', () => {
    const { edges, written } = setup({ options: { defaultEdgeOptions: () => ({ type: 'step' }) } });
    edges.updateEdge('e0', (edge) => ({ label: edge.type ?? 'no type' }));
    expect(written.at(-1)?.[0]).toEqual({ id: 'e0', source: 'n0', target: 'n1', label: 'no type' });
    expect(edges.edge('nobody')).toBeUndefined();
  });
});

describe('the stacking order', () => {
  const zIndexMode = signal<'basic' | 'manual'>('basic');
  const elevateEdgesOnSelect = signal(true);
  const flow = () => {
    zIndexMode.set('basic');
    elevateEdgesOnSelect.set(true);
    const parts = setup({ options: { zIndexMode, elevateEdgesOnSelect } });
    parts.nodes.addNodes([
      testNode('group', 0, 0, { zIndex: 3 }),
      testNode('child', 0, 0, { parentId: 'group' }),
      testNode('raised', 0, 0, { zIndex: 5 }),
    ]);
    parts.edges.addEdges([
      { id: 'inside', source: 'n0', target: 'child' },
      { id: 'own', source: 'n0', target: 'n1', zIndex: 7 },
      { id: 'root', source: 'n0', target: 'raised' },
    ]);
    return parts;
  };

  it('is 0 between unselected root nodes, whatever their z', () => {
    const { edges } = flow();
    expect([edges.zIndex('e0'), edges.zIndex('own'), edges.zIndex('root'), edges.zIndex('nobody')]).toEqual([
      0, 7, 0, 0,
    ]);
  });

  it('is raised above a child node and by 1000 for a selected edge', () => {
    const { edges } = flow();
    expect(edges.zIndex('inside')).toBe(4);
    edges.updateEdge('own', { selected: true });
    expect(edges.zIndex('own')).toBe(1007);
    elevateEdgesOnSelect.set(false);
    expect(edges.zIndex('own')).toBe(7);
  });

  it('does not follow a node whose stacking order does not count', () => {
    const { edges, nodes } = setup({ options: { zIndexMode, elevateEdgesOnSelect } });
    nodes.setNodes([testNode('group', 0, 0), testNode('child', 0, 0, { parentId: 'group' }), testNode('n', 0, 0)]);
    edges.setEdges([
      { id: 'plain', source: 'group', target: 'n' },
      { id: 'inside', source: 'child', target: 'n' },
    ]);
    nodes.takeAsked();
    edges.zIndex('plain');
    expect(nodes.takeAsked()).toEqual([]);
    edges.zIndex('inside');
    // Its group places it.
    expect(nodes.takeAsked()).toEqual(['child', 'group']);
  });

  it('is raised above a selected node only with elevation', () => {
    const { nodes, edges } = flow();
    nodes.updateNode('raised', { selected: true });
    expect(edges.zIndex('root')).toBe(1005);
    elevateEdgesOnSelect.set(false);
    expect(edges.zIndex('root')).toBe(0);
  });

  it('is the one of the edge in manual mode and without its nodes', () => {
    const { edges } = flow();
    edges.updateEdge('own', { selected: true, target: 'child' });
    zIndexMode.set('manual');
    expect([edges.zIndex('own'), edges.zIndex('inside')]).toEqual([7, 0]);
    zIndexMode.set('basic');
    edges.updateEdge('own', { target: 'gone' });
    expect(edges.zIndex('own')).toBe(7);
  });
});

describe('a broken edge', () => {
  it('is reported once and leaves the others alone', () => {
    const { clock, nodes, edges, errors } = setup();
    edges.addEdges([
      { id: 'no handle', source: 'n0', target: 'n1', targetHandle: 'gone' },
      { id: 'no source', source: 'gone', target: 'n1' },
      { id: 'no target', source: 'n0', target: 'gone' },
    ]);
    const read = () => edges.ids().map((id) => edges.endpoints(id) !== undefined);
    for (const y of [1, 2, 3]) {
      nodes.updateNode('n1', { position: { x: 0, y } });
      expect(read()).toEqual([true, true, true, false, false, false]);
      clock.advance(16);
    }
    expect(errors).toEqual([
      { code: '008', message: 'Couldn\'t create edge for target handle id: "gone", edge id: no handle.' },
      { code: 'missing-node', message: 'The source node "gone" of edge "no source" does not exist.' },
      { code: 'missing-node', message: 'The target node "gone" of edge "no target" does not exist.' },
    ]);
  });

  it('is not reported when the node comes in time, the edge goes, or a node has no size yet', () => {
    const { clock, nodes, edges, errors } = setup();
    edges.addEdges([
      { id: 'early', source: 'n0', target: 'late' },
      { id: 'short', source: 'n0', target: 'never' },
    ]);
    expect([edges.endpoints('early'), edges.endpoints('short')]).toEqual([undefined, undefined]);
    nodes.addNodes({ id: 'late', position: { x: 0, y: 0 }, data: {} });
    edges.setEdges((list) => list.filter(({ id }) => id !== 'short'));
    clock.advance(16);
    expect(edges.endpoints('early')).toBeUndefined();
    clock.advance(16);
    expect(errors).toEqual([]);
  });

  it('asks for no frame on the server', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const { clock, edges, errors } = setup();
    edges.updateEdge('e0', { target: 'gone' });
    expect(edges.endpoints('e0')).toBeUndefined();
    expect(clock.waiting).toBe(0);
    expect(errors).toEqual([]);
  });

  it('is forgotten when the flow ends before the report', () => {
    const { clock, edges, errors } = setup();
    edges.updateEdge('e0', { target: 'gone' });
    edges.endpoints('e0');
    expect(clock.waiting).toBe(1);
    edges.reset();
    expect(clock.waiting).toBe(0);
    expect(errors).toEqual([]);
  });
});

describe('connections', () => {
  it('of one handle are worked out again only when they change, and look at the edges of the node alone', () => {
    const { edges } = setup({ count: 100 });
    const read = (nodeId: string) => counted(() => edges.connections({ nodeId, type: 'source' }));
    const [one, other] = [read('n1'), read('n50')];
    expect(ids(one.value())).toEqual(['e1']);
    expect([one.runs(), other.runs()]).toEqual([1, 1]);
    // An edge says who reads it.
    const touched: string[] = [];
    const watch = (edge: Edge): Edge => ({
      ...edge,
      get source() {
        touched.push(edge.id);
        return edge.source;
      },
    });
    edges.draft();
    edges.apply([
      { id: 'w1', type: 'add', item: watch({ id: 'w1', source: 'n1', target: 'n3' }) },
      { id: 'w2', type: 'add', item: watch({ id: 'w2', source: 'n60', target: 'n61' }) },
    ]);
    touched.length = 0;
    expect(ids(one.value())).toEqual(['e1', 'w1']);
    expect(new Set(touched)).toEqual(new Set(['w1']));
    expect([one.runs(), other.runs()]).toEqual([1, 0]);
  });

  it('are found by node, type and handle, as upstream does', () => {
    const { edges } = setup();
    edges.addEdges([
      { id: 'a', source: 'n0', target: 'n3', sourceHandle: 'top' },
      { id: 'b', source: 'n2', target: 'n0', targetHandle: 'top' },
    ]);
    expect(ids(edges.connections({ nodeId: 'n0' }))).toEqual(['e0', 'a', 'b']);
    expect(ids(edges.connections({ nodeId: 'n0', type: 'source' }))).toEqual(['e0', 'a']);
    expect(ids(edges.connections({ nodeId: 'n0', type: 'source', handleId: null }))).toEqual(['e0', 'a']);
    expect(ids(edges.connections({ nodeId: 'n0', type: 'source', handleId: 'top' }))).toEqual(['a']);
    expect(edges.connections({ nodeId: 'n0', type: 'target', handleId: 'top' })).toEqual([
      { edgeId: 'b', source: 'n2', target: 'n0', sourceHandle: null, targetHandle: 'top' },
    ]);
    expect(edges.connections({ nodeId: 'nobody' })).toEqual([]);
  });

  it('keep the order of the list, and one of two parallel edges stays when the other goes', () => {
    const { edges } = setup();
    const all = computed(() => ids(edges.connections({ nodeId: 'n1' })));
    expect(all()).toEqual(['e0', 'e1']);
    edges.setEdges((list) => [...list].reverse());
    expect(all()).toEqual(['e1', 'e0']);
    edges.addEdges({ id: 'twin', source: 'n0', target: 'n1' });
    expect(all()).toEqual(['e1', 'twin']);
    edges.setEdges((list) => list.filter(({ id }) => id !== 'twin'));
    expect(all()).toEqual(['e1', 'e0']);
    edges.updateEdge('e0', { source: 'n3' });
    expect(ids(edges.connections({ nodeId: 'n0' }))).toEqual([]);
    expect(ids(edges.connections({ nodeId: 'n3', type: 'source' }))).toEqual(['e0']);
  });
});

describe('the markers in use', () => {
  const arrow = { type: MarkerType.Arrow };

  it('are there once each, with the default colour and the markers of the default options', () => {
    const defaultMarkerColor = signal<string | null>('red');
    const { edges } = setup({
      options: { id: () => 'flow', defaultMarkerColor, defaultEdgeOptions: () => ({ markerStart: arrow }) },
    });
    edges.setEdges((list) => list.map((edge) => ({ ...edge, markerEnd: { ...arrow, width: 5 } })));
    edges.updateEdge('e0', { markerStart: 'custom' });
    expect(edges.markers()).toEqual([
      { id: 'flow__type=arrow', type: 'arrow', color: 'red' },
      { id: 'flow__type=arrow&width=5', type: 'arrow', width: 5, color: 'red' },
    ]);
    defaultMarkerColor.set('blue');
    expect(edges.markers()[0]?.color).toBe('blue');
  });

  it('do not change when a node moves or an edge is selected', () => {
    const { nodes, edges } = setup({ options: { defaultEdgeOptions: () => ({ markerEnd: arrow }) } });
    const markers = counted(() => edges.markers());
    const before = markers.value();
    markers.runs();
    nodes.updateNode('n1', { position: { x: 5, y: 5 } });
    edges.updateEdge('e0', { selected: true });
    edges.addEdges({ id: 'new', source: 'n0', target: 'n2' });
    expect(markers.runs()).toBe(0);
    expect(edges.markers()).toBe(before);
  });
});

describe('a write', () => {
  it('is one transaction by the api, and every read shows it on the next line', () => {
    const { edges, committed } = setup();
    const followed = computed(() => edges.edge('e0')?.label);
    expect(followed()).toBeUndefined();
    edges.updateEdge('e0', { label: 'one' });
    expect([followed(), edges.list()[0]?.label, edges.edge('e0')?.label]).toEqual(['one', 'one', 'one']);
    edges.addEdges({ id: 'new', source: 'n0', target: 'n2' });
    expect([edges.ids(), edges.list().length]).toEqual([['e0', 'e1', 'e2', 'new'], 4]);
    edges.setEdges((list) => list.slice(2));
    expect([edges.ids(), edges.edge('e0')]).toEqual([['e2', 'new'], undefined]);
    edges.updateEdgeData('new', { weight: 1 });
    expect(edges.edge('new')?.data).toEqual({ weight: 1 });
    expect(committed).toHaveLength(4);
    expect(new Set(committed.map(({ meta }) => meta.origin))).toEqual(new Set(['api']));
  });

  it('merges by default and replaces when asked', () => {
    const { edges, changes } = setup();
    edges.updateEdge('e0', { data: { a: 1, b: 2 }, animated: true });
    edges.updateEdgeData('e0', { b: 3 });
    edges.updateEdgeData('e0', (edge) => ({ c: edge.data?.['a'] }));
    expect(edges.edge('e0')?.data).toEqual({ a: 1, b: 3, c: 1 });
    edges.updateEdgeData('e0', { d: 4 }, { replace: true });
    expect(edges.edge('e0')).toMatchObject({ data: { d: 4 }, animated: true });
    edges.updateEdge('e0', { id: 'e0', source: 'n0', target: 'n2' }, { replace: true });
    expect(edges.edge('e0')).toEqual({ id: 'e0', source: 'n0', target: 'n2' });
    // Not an edge, so there is nothing to put in its place.
    edges.updateEdge('e0', { label: 'merged' }, { replace: true });
    expect(edges.edge('e0')).toEqual({ id: 'e0', source: 'n0', target: 'n2', label: 'merged' });
    expect(changes[1]).toEqual([{ id: 'e0', type: 'data', data: { b: 3 } }]);
  });

  it('is the smallest change that says it', () => {
    const { edges, changes, committed } = setup();
    edges.updateEdge('e0', { source: 'n0', selected: true });
    edges.updateEdge('e0', (edge) => ({ ...edge, label: 'x' }));
    edges.setEdges((list) => list.map((edge) => ({ ...edge })));
    edges.updateEdgeData('e0', {});
    edges.updateEdgeData('e0', {});
    edges.updateEdge('nobody', { label: 'x' });
    edges.updateEdgeData('nobody', { x: 1 });
    expect(changes).toEqual([
      [select('e0')],
      [{ id: 'e0', type: 'update', item: { label: 'x' } }],
      [{ id: 'e0', type: 'data', data: {} }],
    ]);
    expect(committed).toHaveLength(3);
  });

  it('of a list removes, inserts, changes and orders, and can be undone', () => {
    const { transactions, edges, changes, committed } = setup();
    const before = edges.list();
    const next = [
      { id: 'first', source: 'n0', target: 'n3' },
      { id: 'e2', source: 'n2', target: 'n3', label: 'x' },
      { id: 'e0', source: 'n0', target: 'n1' },
      { id: 'last', source: 'n1', target: 'n3' },
    ];
    edges.setEdges(next);
    expect(edges.list()).toEqual(next);
    expect(changes[0]).toEqual([
      { id: 'first', type: 'add', item: next[0], index: 0 },
      { id: 'last', type: 'add', item: next[3] },
      { id: 'e1', type: 'remove' },
      { id: 'e2', type: 'update', item: { label: 'x' } },
    ]);
    transactions.commit(committed[0]?.inverse ?? {});
    expect(edges.list()).toEqual(before);
  });

  it('may give an edge another id', () => {
    const { edges } = setup();
    edges.updateEdge('e1', { id: 'renamed' });
    expect(edges.ids()).toEqual(['e0', 'renamed', 'e2']);
    expect([edges.edge('e1'), edges.edge('renamed')?.source]).toEqual([undefined, 'n1']);
    expect(ids(edges.connections({ nodeId: 'n1' }))).toEqual(['e0', 'renamed']);
  });

  it('changes the ids and the selection only when they are concerned', () => {
    const { edges, transactions } = setup();
    const [list, selection] = [counted(() => edges.ids()), counted(() => edges.selectedIds())];
    expect([list.runs(), selection.runs()]).toEqual([1, 1]);
    edges.updateEdge('e0', { label: 'x' });
    expect([list.runs(), selection.runs()]).toEqual([0, 0]);
    transactions.commit({ edgeChanges: [select('e2'), select('e0')] });
    expect(list.runs()).toBe(0);
    expect(selection.value()).toEqual(['e0', 'e2']);
    edges.setEdges((all) => [...all].reverse());
    expect(selection.value()).toEqual(['e2', 'e0']);
    edges.setEdges((all) => all.slice(1));
    expect(selection.value()).toEqual(['e0']);
  });

  it('tells once each edge and each reader what concerns them', () => {
    const { edges } = setup();
    const readers = edges.ids().map((id) => counted(() => edges.edge(id)));
    expect(readers.map(({ runs }) => runs())).toEqual([1, 1, 1]);
    edges.setEdges((list) => list.map((edge) => (edge.id === 'e1' ? { ...edge, label: 'x' } : edge)));
    expect(readers.map(({ runs }) => runs())).toEqual([0, 1, 0]);
  });

  it('reports an id that is there twice, and takes the last edge', () => {
    const { edges, errors } = setup();
    edges.setEdges([
      { id: 'a', source: 'n0', target: 'n1' },
      { id: 'b', source: 'n1', target: 'n2' },
      { id: 'a', source: 'n2', target: 'n3' },
    ]);
    expect(edges.list().map(({ id, source }) => `${id} ${source}`)).toEqual(['a n2', 'b n1']);
    edges.addEdges({ id: 'b', source: 'n0', target: 'n1' });
    expect(edges.edge('b')?.source).toBe('n1');
    expect(errors.map(({ message }) => message)).toEqual(['Duplicate edge id "a".', 'Duplicate edge id "b".']);
  });

  it('is refused in a computed', () => {
    const { edges } = setup();
    const wrong = computed(() => {
      edges.updateEdge('e0', { label: 'x' });
    });
    expect(() => {
      wrong();
    }).toThrow();
    expect(edges.edge('e0')?.label).toBeUndefined();
  });
});

describe('transact', () => {
  it('shows its writes to every read, and is one step with one changeset', () => {
    const { transactions, edges, changes, committed, written } = setup();
    transactions.transact(() => {
      edges.addEdges({ id: 'new', source: 'n0', target: 'n2' });
      edges.updateEdge('new', { label: 'x' });
      edges.updateEdge('new', (edge) => ({ label: `${String(edge.label)}y`, selected: true }));
      expect(edges.edge('new')?.label).toBe('xy');
      expect(edges.selectedIds()).toEqual(['new']);
      expect(ids(edges.connections({ nodeId: 'n0' }))).toEqual(['e0', 'new']);
      expect(edges.endpoints('new')).toBeDefined();
      expect(written).toEqual([]);
    });
    expect(edges.edge('new')?.label).toBe('xy');
    expect([changes.length, committed.length, written.length]).toEqual([1, 1, 1]);
  });

  it('leaves the same objects, order and indexes when it throws', () => {
    const { transactions, edges, written } = setup();
    const before = edges.list();
    const connections = edges.connections({ nodeId: 'n1' });
    const wrong = () => {
      transactions.transact(() => {
        edges.setEdges((list) => [...list].reverse().slice(1));
        edges.updateEdge('e0', { selected: true, target: 'n3' });
        throw new Error('no');
      });
    };
    expect(wrong).toThrow('no');
    expect(edges.list().every((edge, index) => edge === before[index])).toBe(true);
    expect([edges.ids(), edges.selectedIds(), written]).toEqual([['e0', 'e1', 'e2'], [], []]);
    expect(edges.connections({ nodeId: 'n1' })).toEqual(connections);
  });

  it('can end a draft twice', () => {
    const { edges } = setup();
    const end = edges.draft();
    end();
    edges.updateEdge('e0', { label: 'x' });
    end();
    expect(edges.edge('e0')?.label).toBe('x');
  });
});

it('finds default options equal that say the same', () => {
  const defaultEdgeOptions = signal({ type: 'step' });
  const { edges } = setup({ options: { defaultEdgeOptions } });
  const before = edges.edge('e0');
  defaultEdgeOptions.set({ type: 'step' });
  expect(edges.edge('e0')).toBe(before);
  expect(shallowEqual(edges.edge('e0'), before)).toBe(true);
});
