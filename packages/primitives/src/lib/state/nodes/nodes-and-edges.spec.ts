import { computed, signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { EdgesState, FlowClock, FlowTransactions, NodesState } from '../../contracts';
import { FakeClock, createFlowInjector, describeEdgesState, testNode } from '../../testing-internal';

/** The real states of nodes and edges, with the real write path. */
function createFlow(nodes: readonly Node[] = [], edges: readonly Edge[] = []) {
  const clock = new FakeClock();
  const injector = createFlowInjector({ provide: FlowClock, useValue: clock });
  const own = { nodes: signal(nodes), edges: signal(edges) };
  const state = { nodes: injector.get(NodesState), edges: injector.get(EdgesState) };
  const written = { nodes: 0, edges: 0 };
  state.nodes
    .connectArray({
      value: own.nodes,
      initial: signal(undefined),
      write: (next) => {
        written.nodes += 1;
        own.nodes.set(next);
      },
    })
    .sync();
  state.edges
    .connectArray({
      value: own.edges,
      initial: signal(undefined),
      write: (next) => {
        written.edges += 1;
        own.edges.set(next);
      },
    })
    .sync();
  return { ...state, injector, own, written, clock, transactions: injector.get(FlowTransactions) };
}

/** `n0` over `n1` over `n2`, connected in a row by `e0` and `e1`. */
const chain = () =>
  createFlow(
    [testNode('n0', 0, 0), testNode('n1', 0, 100), testNode('n2', 0, 200)],
    [
      { id: 'e0', source: 'n0', target: 'n1' },
      { id: 'e1', source: 'n1', target: 'n2' },
    ],
  );

describeEdgesState('DefaultEdgesState over DefaultNodesState', () => createFlow().injector);

describe('nodes and edges together', () => {
  it('works out the edges of the moved node, and no other', () => {
    const { nodes, edges } = chain();
    const runs: string[] = [];
    const ends = ['e0', 'e1'].map((id) =>
      computed(() => {
        const at = edges.endpoints(id);
        runs.push(id);
        return at;
      }),
    );
    const read = () => ends.map((end) => end()?.sourceY);
    expect(read()).toEqual([40, 140]);
    runs.length = 0;
    nodes.updateNode('n0', { position: { x: 0, y: 10 } });
    expect(read()).toEqual([50, 140]);
    expect(runs).toEqual(['e0']);
    runs.length = 0;
    nodes.updateNodeData('n1', { label: 'new' });
    read();
    expect(runs).toEqual([]);
  });

  it('names the edges of the nodes that changed', () => {
    const { nodes, edges } = chain();
    edges.takeChangedIds(nodes.takeChangedIds());
    nodes.updateNode('n2', { position: { x: 5, y: 200 } });
    expect(edges.takeChangedIds(nodes.takeChangedIds())).toEqual(['e1']);
    expect(edges.takeChangedIds(nodes.takeChangedIds())).toEqual([]);
  });

  it('removes a node with its edges in one transaction, and the inverse brings both back', () => {
    const { nodes, edges, transactions, own, written } = chain();
    const before = { nodes: nodes.list(), edges: edges.list(), end: edges.endpoints('e0') };
    const removal = transactions.commit({
      nodeChanges: [{ id: 'n1', type: 'remove' }],
      edgeChanges: [
        { id: 'e0', type: 'remove' },
        { id: 'e1', type: 'remove' },
      ],
    });
    expect([nodes.ids(), edges.ids()]).toEqual([['n0', 'n2'], []]);
    expect(edges.connections({ nodeId: 'n0' })).toEqual([]);
    expect([own.nodes().length, own.edges().length]).toEqual([2, 0]);
    expect(written).toEqual({ nodes: 1, edges: 1 });

    transactions.commit(removal?.inverse ?? {}, { origin: 'history' });
    expect(nodes.list()).toEqual(before.nodes);
    expect(edges.list()).toEqual(before.edges);
    expect(edges.endpoints('e0')).toEqual(before.end);
    expect(edges.connections({ nodeId: 'n1' })).toHaveLength(2);
  });

  it('leaves an edge without end points when only its node goes, until the node is back', () => {
    const { nodes, edges } = chain();
    const end = computed(() => edges.endpoints('e0'));
    expect(end()).toBeDefined();
    nodes.setNodes((list) => list.filter(({ id }) => id !== 'n1'));
    expect(end()).toBeUndefined();
    expect(edges.ids()).toEqual(['e0', 'e1']);
    nodes.addNodes(testNode('n1', 0, 300));
    expect(end()?.targetY).toBe(300);
  });

  it('ends an edge at the sizes and handles of the data, then at the measured ones (US-105-07)', () => {
    const { nodes, edges } = chain();
    expect(edges.endpoints('e0')).toMatchObject({ sourceX: 50, sourceY: 40, targetX: 50, targetY: 100 });
    nodes.setMeasurements([
      {
        id: 'n0',
        dimensions: { width: 200, height: 80 },
        handles: {
          source: [{ id: null, nodeId: 'n0', type: 'source', position: 'bottom', x: 99, y: 78, width: 2, height: 2 }],
          target: null,
        },
      },
    ]);
    expect(edges.endpoints('e0')).toMatchObject({ sourceX: 100, sourceY: 80 });
  });

  it('shows a draft of both, and takes both back when the function throws', () => {
    const { nodes, edges, transactions, written } = chain();
    const before = { nodes: nodes.list(), edges: edges.list(), end: edges.endpoints('e0') };
    const write = (): void => {
      nodes.addNodes(testNode('n3', 0, 300));
      edges.addEdges({ id: 'e2', source: 'n2', target: 'n3' });
      nodes.updateNode('n3', { position: { x: 0, y: 400 } });
      expect(edges.endpoints('e2')).toMatchObject({ sourceY: 240, targetY: 400 });
      transactions.commit({
        nodeChanges: [{ id: 'n0', type: 'remove' }],
        edgeChanges: [{ id: 'e0', type: 'remove' }],
      });
      expect(edges.endpoints('e0')).toBeUndefined();
    };
    expect(() => {
      transactions.transact(() => {
        write();
        throw new Error('stop');
      });
    }).toThrow('stop');
    expect(nodes.list()).toBe(before.nodes);
    expect(edges.list()).toEqual(before.edges);
    expect(edges.endpoints('e0')).toEqual(before.end);
    expect(edges.endpoints('e2')).toBeUndefined();
    expect(written).toEqual({ nodes: 0, edges: 0 });

    transactions.transact(write);
    expect([nodes.ids(), edges.ids()]).toEqual([
      ['n1', 'n2', 'n3'],
      ['e1', 'e2'],
    ]);
    expect(edges.endpoints('e2')).toMatchObject({ targetY: 400 });
    expect(written).toEqual({ nodes: 1, edges: 1 });
  });

  it('takes a drag back, with the edges at the node', () => {
    const { nodes, edges, transactions, clock, own } = chain();
    const drag = transactions.begin({ label: 'drag' });
    drag.update({ nodeChanges: [{ id: 'n1', type: 'position', position: { x: 30, y: 100 }, dragging: true }] });
    clock.advance(16);
    expect(edges.endpoints('e0')).toMatchObject({ targetX: 80 });
    drag.rollback();
    expect(edges.endpoints('e0')).toMatchObject({ targetX: 50 });
    expect(nodes.node('n1')?.position.x).toBe(0);
    expect(own.nodes()[1]?.position.x).toBe(0);
  });
});
