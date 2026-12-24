// The methods of the instance, against the services of the library: nothing is faked but the browser and the keys.
import { computed, isSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CommittedTransaction, NodeChangeset } from '@wireloom/kernel';
import {
  EdgesState,
  FlowCommands,
  FlowMeasurer,
  FlowOptions,
  NodesState,
  SelectionState,
  ViewportState,
} from '../contracts';
import { createDragFlow, type Setup } from '../drag/drag-harness.test-d';
import { createFlowInjector, testNode } from '../testing-internal';
import { FLOW_INSTANCE } from '../tokens';
import type { WireloomInstance } from '../types';

/** `a` and `b` in a row with an edge between them, and `c` below, selected as the edge is. */
function createFlow(setup: Partial<Setup> = {}) {
  const flow = createDragFlow({
    nodes: [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 0, 300, { selected: true })],
    edges: [{ id: 'ab', source: 'a', target: 'b', selected: true }],
    ...setup,
  });
  return { ...flow, instance: flow.injector.get(FLOW_INSTANCE) };
}
const idsOf = (elements: readonly { readonly id: string }[]) => elements.map(({ id }) => id);

describe('the flow instance', () => {
  it('has every method of upstream, and those of its own', () => {
    // The instance tables of plan/PARITY.md. The type says the same; this is what is there at run time.
    const upstream = `getNodes setNodes addNodes getNode getInternalNode updateNode updateNodeData changeParent
      getNodesBounds getEdges setEdges addEdges getEdge updateEdge updateEdgeData getNodeConnections zoomIn zoomOut
      zoomTo getZoom setViewport getViewport screenToFlowPosition flowToScreenPosition viewportInitialized
      deleteElements fitView fitBounds setCenter getIntersectingNodes isNodeIntersecting toObject`;
    const own = 'id getSelectedNodes getSelectedEdges setInteractive transact commands';
    const { instance } = createFlow();
    expect(Object.keys(instance).sort()).toEqual(`${upstream} ${own}`.split(/\s+/).sort());
  });

  it('reads and writes nodes', () => {
    const { instance, state } = createFlow();
    expect(instance.getNodes()).toEqual(state.list());
    expect(instance.getNodes()).not.toBe(state.list());
    expect(instance.getNode('a')).toBe(state.node('a'));
    expect(instance.getNode('x')).toBeUndefined();

    instance.addNodes(testNode('d', 0, 600));
    instance.addNodes([testNode('e', 0, 700), testNode('f', 0, 800)]);
    expect(idsOf(instance.getNodes())).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    instance.setNodes((nodes) => nodes.filter(({ id }) => id !== 'e'));
    expect(idsOf(instance.getNodes())).toEqual(['a', 'b', 'c', 'd', 'f']);
    instance.setNodes(instance.getNodes().slice(0, 3));
    expect(idsOf(instance.getNodes())).toEqual(['a', 'b', 'c']);

    instance.updateNode('a', { hidden: true });
    instance.updateNode('a', (node) => ({ position: { x: node.position.x + 5, y: 5 } }));
    expect(instance.getNode('a')).toMatchObject({ hidden: true, position: { x: 5, y: 5 }, data: { label: 'a' } });
    instance.updateNode('a', testNode('a', 0, 0), { replace: true });
    expect(instance.getNode('a')).toEqual(testNode('a', 0, 0));

    instance.updateNodeData('a', { done: true });
    instance.updateNodeData('a', ({ data }) => ({ label: `${String(data['label'])}!` }));
    expect(instance.getNode('a')?.data).toEqual({ label: 'a!', done: true });
    instance.updateNodeData('a', { done: false }, { replace: true });
    expect(instance.getNode('a')?.data).toEqual({ done: false });
  });

  it('knows where nodes are, and moves them between parents', () => {
    const { instance } = createFlow();
    instance.changeParent('c', 'b');
    expect(instance.getNode('c')).toMatchObject({ parentId: 'b', position: { x: -200, y: 300 } });
    expect(instance.getInternalNode('c')?.internals.positionAbsolute).toEqual({ x: 0, y: 300 });
    instance.changeParent('c', null);
    expect(instance.getNode('c')).toMatchObject({ position: { x: 0, y: 300 } });
    const b = instance.getNode('b');
    expect(instance.getNodesBounds(['a', ...(b ? [b] : [])])).toEqual({ x: 0, y: 0, width: 300, height: 40 });
  });

  it('reads and writes edges', () => {
    const { instance, edges } = createFlow({ options: { defaultEdgeOptions: { animated: true } } });
    expect(instance.getEdges()).toEqual(edges.list());
    expect(instance.getEdges()).not.toBe(edges.list());
    // As upstream, without the default options: what is written back must not have them.
    expect(instance.getEdge('ab')).toBe(edges.list()[0]);
    expect(instance.getEdge('x')).toBeUndefined();

    instance.addEdges({ id: 'bc', source: 'b', target: 'c' });
    instance.addEdges([{ id: 'ca', source: 'c', target: 'a' }]);
    expect(idsOf(instance.getEdges())).toEqual(['ab', 'bc', 'ca']);
    instance.setEdges((list) => list.slice(0, 2));
    expect(idsOf(instance.getEdges())).toEqual(['ab', 'bc']);

    instance.updateEdge('bc', { label: 'one' });
    instance.updateEdge('bc', ({ label }) => ({ label: `${String(label)} two` }));
    instance.updateEdgeData('bc', { weight: 1 });
    instance.updateEdgeData('bc', ({ data }) => ({ more: data?.['weight'] }));
    expect(instance.getEdge('bc')).toMatchObject({ label: 'one two', data: { weight: 1, more: 1 } });
    instance.updateEdgeData('bc', { weight: 2 }, { replace: true });
    expect(instance.getEdge('bc')?.data).toEqual({ weight: 2 });
    instance.updateEdge('bc', { id: 'bc', source: 'b', target: 'c' }, { replace: true });
    expect(instance.getEdge('bc')).toEqual({ id: 'bc', source: 'b', target: 'c' });
  });

  it('finds the connections of a node and of a handle', () => {
    const { instance, edges } = createFlow();
    const connection = { edgeId: 'ab', source: 'a', target: 'b', sourceHandle: null, targetHandle: null };
    expect(instance.getNodeConnections({ nodeId: 'a' })).toEqual([connection]);
    expect(instance.getNodeConnections({ nodeId: 'a' })).not.toBe(edges.connections({ nodeId: 'a' }));
    expect(instance.getNodeConnections({ nodeId: 'a', type: 'source' })).toEqual([connection]);
    expect(instance.getNodeConnections({ nodeId: 'a', type: 'target' })).toEqual([]);
    expect(instance.getNodeConnections({ nodeId: 'a', type: 'source', handleId: 'x' })).toEqual([]);
  });

  it('moves the viewport and answers with promises', async () => {
    const { instance, viewport } = createFlow();
    expect(await instance.setViewport({ x: 10, y: 20, zoom: 1 })).toBe(true);
    expect([instance.getViewport(), instance.getZoom()]).toEqual([{ x: 10, y: 20, zoom: 1 }, 1]);
    expect(instance.getViewport()).not.toBe(viewport.viewport());
    expect(await instance.zoomIn()).toBe(true);
    expect(instance.getZoom()).toBeCloseTo(1.2);
    expect(await instance.zoomOut()).toBe(true);
    expect(instance.getZoom()).toBeCloseTo(1);
    expect(await instance.zoomTo(1.5)).toBe(true);
    expect(instance.getZoom()).toBe(1.5);
    expect(await instance.setCenter(100, 20, { zoom: 2 })).toBe(true);
    expect(instance.getViewport()).toEqual({ x: 200, y: 260, zoom: 2 });
    expect(await instance.fitBounds({ x: 0, y: 0, width: 400, height: 300 }, { padding: 0 })).toBe(true);
    expect(instance.getViewport()).toEqual({ x: 0, y: 0, zoom: 2 });
    expect(instance.viewportInitialized()).toBe(true);
  });

  it('fits the nodes, and is told when a transition was interrupted', async () => {
    const { instance, frame } = createFlow();
    const fitted = instance.fitView({ nodes: [{ id: 'a' }], padding: 0, maxZoom: 2 });
    TestBed.tick();
    expect(await fitted).toBe(true);
    expect(instance.getViewport()).toEqual({ x: 300, y: 260, zoom: 2 });
    const slow = instance.zoomTo(1, { duration: 100 });
    frame();
    void instance.setViewport({ x: 0, y: 0, zoom: 1 });
    expect(await slow).toBe(false);
  });

  it('converts between the window and the flow', async () => {
    const { injector, instance } = createFlow();
    injector.get(FlowMeasurer).observeContainer(document.createElement('div'));
    await instance.setViewport({ x: 10, y: 20, zoom: 2 });
    expect(instance.screenToFlowPosition({ x: 30, y: 60 })).toEqual({ x: 10, y: 20 });
    expect(instance.screenToFlowPosition({ x: 30, y: 60 }, { snapToGrid: true, snapGrid: [15, 15] })).toEqual({
      x: 15,
      y: 15,
    });
    expect(instance.flowToScreenPosition({ x: 10, y: 20 })).toEqual({ x: 30, y: 60 });
  });

  it('deletes nodes with their edges, before the promise settles', async () => {
    const { instance } = createFlow();
    const deleted = instance.deleteElements({ nodes: [{ id: 'a' }] });
    expect([idsOf(instance.getNodes()), instance.getEdges()]).toEqual([['b', 'c'], []]);
    const { deletedNodes, deletedEdges } = await deleted;
    expect([idsOf(deletedNodes), idsOf(deletedEdges)]).toEqual([['a'], ['ab']]);
  });

  it('finds the nodes something overlaps', () => {
    const { instance } = createFlow();
    instance.updateNode('b', { position: { x: 50, y: 0 } });
    expect(idsOf(instance.getIntersectingNodes({ id: 'a' }))).toEqual(['b']);
    expect(instance.getIntersectingNodes({ id: 'a' }, false)).toEqual([]);
    expect(instance.getIntersectingNodes({ id: 'a' }, true, [])).toEqual([]);
    const area = { x: 0, y: 0, width: 110, height: 100 };
    expect(instance.isNodeIntersecting({ id: 'b' }, area)).toBe(true);
    expect(instance.isNodeIntersecting({ id: 'b' }, area, false)).toBe(false);
  });

  it('knows what is selected, and follows nothing else', () => {
    const { injector, instance, state } = createFlow();
    let runs = 0;
    const selected = computed(() => {
      runs += 1;
      return [instance.getSelectedNodes(), instance.getSelectedEdges()];
    });
    expect(selected()).toEqual([[instance.getNode('c')], [instance.getEdge('ab')]]);
    instance.updateNode('a', { position: { x: 1, y: 1 } });
    selected();
    expect(runs).toBe(1);
    injector.get(SelectionState).replace({ nodes: ['a'] });
    expect(selected()).toEqual([[state.node('a')], []]);
  });

  it('gives a document of copies', () => {
    const { instance } = createFlow();
    const saved = instance.toObject();
    expect(saved).toEqual({
      nodes: instance.getNodes(),
      edges: instance.getEdges(),
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    expect(saved.nodes[0]).not.toBe(instance.getNode('a'));
    expect(saved.edges[0]).not.toBe(instance.getEdge('ab'));
    expect(JSON.parse(JSON.stringify(saved))).toEqual(saved);
  });

  it('works without the object around the method, as the hook of upstream does', () => {
    const { instance } = createFlow();
    const addNodes = instance.addNodes.bind(undefined);
    const getNodes = instance.getNodes.bind(undefined);
    instance.transact.bind(undefined)(() => {
      addNodes(testNode('d', 0, 0));
    });
    expect(getNodes()).toHaveLength(4);
  });

  it('can be built from other implementations of the contracts', () => {
    const node = testNode('only', 0, 0);
    const injector = createFlowInjector({ provide: NodesState, useValue: { list: () => [node], node: () => node } });
    expect(injector.get(FLOW_INSTANCE).getNodes()).toEqual([node]);
  });

  it('leaves out a selected id without a node, which a selection of the application may still have', () => {
    const [node, nodeIds] = [testNode('here', 0, 0), signal(['gone', 'here'])];
    const injector = createFlowInjector(
      { provide: NodesState, useValue: { node: (id: string) => (id === 'here' ? node : undefined) } },
      { provide: SelectionState, useValue: { nodeIds } },
    );
    expect(injector.get(FLOW_INSTANCE).getSelectedNodes()).toEqual([node]);
  });
});

describe('writes through the instance', () => {
  function record(instance: WireloomInstance, flow: ReturnType<typeof createFlow>, write: () => void) {
    const emitted: NodeChangeset[] = [];
    const stop = flow.events.on('nodeChanges', (changes) => emitted.push(changes));
    flow.committed.length = 0;
    write();
    stop();
    return { emitted: emitted.length, committed: flow.committed as readonly CommittedTransaction[] };
  }

  it('are one transaction each, by the application', () => {
    const flow = createFlow();
    const { instance } = flow;
    const { emitted, committed } = record(instance, flow, () => {
      instance.updateNode('a', { hidden: true });
      instance.setNodes((nodes) => nodes.slice(1));
      instance.addEdges({ id: 'bc', source: 'b', target: 'c' });
    });
    expect(emitted).toBe(2);
    expect(committed.map(({ meta }) => meta.origin)).toEqual(['api', 'api', 'api']);
  });

  it('are one transaction together inside transact, and are seen inside', () => {
    const flow = createFlow();
    const { instance } = flow;
    const { emitted, committed } = record(instance, flow, () => {
      const count = instance.transact(
        () => {
          instance.addNodes([testNode('d', 0, 0), testNode('e', 0, 0)]);
          instance.updateNodeData('d', { done: true });
          instance.addEdges({ id: 'de', source: 'd', target: 'e' });
          return instance.getNodes().length;
        },
        { label: 'paste' },
      );
      expect(count).toBe(5);
    });
    expect(emitted).toBe(1);
    expect(committed.map(({ meta }) => meta)).toEqual([{ origin: 'api', label: 'paste' }]);
    expect(committed[0]).toMatchObject({ nodeChanges: [{ id: 'd' }, { id: 'e' }], edgeChanges: [{ id: 'de' }] });
  });

  it('are only offered in a controlled flow', () => {
    const flow = createFlow({ options: { controlled: true } });
    const { emitted } = record(flow.instance, flow, () => {
      flow.instance.updateNode('a', { hidden: true });
    });
    expect(emitted).toBe(1);
    expect(flow.instance.getNode('a')?.hidden).toBeUndefined();
  });
});

describe('commands and interactivity', () => {
  it('has the commands of the flow', async () => {
    const { injector, instance } = createFlow();
    expect(instance.commands).toBe(injector.get(FlowCommands));
    expect(instance.commands.canExecute('viewport.zoomIn')()).toBe(true);
    await instance.commands.execute('viewport.zoomTo', { zoom: 2 });
    expect(instance.getZoom()).toBe(2);
    expect(instance.commands.canExecute('viewport.zoomIn')()).toBe(false);
  });

  it('switches dragging, connecting and selecting, and nothing else', () => {
    const { injector, instance } = createFlow();
    const options = injector.get(FlowOptions);
    const names = ['nodesDraggable', 'nodesConnectable', 'elementsSelectable', 'panOnDrag', 'zoomOnScroll'] as const;
    const values = () => names.map((name) => options.get(name)());
    instance.setInteractive(false);
    expect(values()).toEqual([false, false, false, true, true]);
    instance.setInteractive(true);
    expect(values()).toEqual([true, true, true, true, true]);
  });

  it('has the id of the flow and whether the viewport is ready, as signals', () => {
    const { injector, instance } = createFlow({ options: { id: 'plan' } });
    expect(instance.id()).toBe('plan');
    expect(isSignal(instance.viewportInitialized)).toBe(true);
    injector.get(ViewportState).setSize({ width: 0, height: 0 });
    expect(instance.viewportInitialized()).toBe(false);
    expect(injector.get(EdgesState).ids()).toEqual(['ab']);
  });
});
