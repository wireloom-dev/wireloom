import { Component, signal } from '@angular/core';
import {
  EdgesState,
  FlowClock,
  FlowOptions,
  FlowTransactions,
  InputPipeline,
  NodesState,
  ViewportState,
} from '../contracts';
import { WlFlow } from '../flow';
import type { KeySample, PointerSample, WheelSample } from '../types';
import {
  FakeClock,
  FakeEdgesState,
  FakeNodesState,
  FakeTransactions,
  FakeViewportState,
  RenderCounter,
  SampleDriver,
  chainEdges,
  createFlowInjector,
  describeEdgesState,
  describeFlowClock,
  describeNodesState,
  fake,
  gridNodes,
  provideFake,
  render,
  renderOnServer,
  targetOf,
} from './index';

const state = () =>
  createFlowInjector(
    { provide: NodesState, useClass: FakeNodesState },
    { provide: EdgesState, useClass: FakeEdgesState },
    { provide: FlowTransactions, useClass: FakeTransactions },
    { provide: ViewportState, useClass: FakeViewportState },
  );

describeNodesState('FakeNodesState', state);
describeEdgesState('FakeEdgesState', state);
describeFlowClock('FakeClock', () => {
  const clock = new FakeClock();
  return {
    clock,
    advance: (milliseconds) => {
      clock.advance(milliseconds);
    },
  };
});

describe('fakes', () => {
  it('names the member a test forgot', () => {
    const options = fake(FlowOptions, { interactive: signal(true) });
    expect(options.interactive()).toBe(true);
    expect(() => options.get('id')).toThrow('The fake of FlowOptions has no "get".');
  });

  it('takes the place of a service of the library', () => {
    const clock = createFlowInjector(provideFake(FlowClock, { now: () => 5 })).get(FlowClock);
    expect(clock.now()).toBe(5);
  });

  it('undoes what a transaction did', () => {
    const injector = state();
    const nodes = injector.get(NodesState);
    const transactions = injector.get(FlowTransactions);
    if (!(transactions instanceof FakeTransactions)) throw new Error('The fake was not used.');
    nodes.setNodes(gridNodes(2));
    const before = nodes.list();
    const live = transactions.begin({ gesture: 'node-drag' });
    live.update({ nodeChanges: [{ type: 'position', id: 'n0', position: { x: 5, y: 5 }, dragging: true }] });
    expect(nodes.node('n0')?.position).toEqual({ x: 5, y: 5 });
    live.rollback();
    expect(nodes.list()).toEqual(before);
    const done = transactions.commit({ nodeChanges: [{ type: 'remove', id: 'n1' }] });
    expect(nodes.ids()).toEqual(['n0']);
    transactions.commit(done.inverse);
    expect(nodes.ids()).toEqual(['n0', 'n1']);
    expect(transactions.committed).toHaveLength(2);
    expect(live.commit()).toBeDefined();
    expect(transactions.transact(() => transactions.canConnect())).toBe(true);
  });

  it('records a gesture as one transaction', () => {
    const injector = state();
    const nodes = injector.get(NodesState);
    const transactions = injector.get(FlowTransactions);
    nodes.setNodes(gridNodes(1));
    const before = nodes.list();
    expect(transactions.begin({}).commit()).toBeUndefined();
    const live = transactions.begin({ gesture: 'node-drag' });
    for (const x of [1, 2]) {
      live.update({ nodeChanges: [{ type: 'position', id: 'n0', position: { x, y: 0 }, dragging: true }] });
    }
    const done = live.commit();
    expect(done?.nodeChanges).toHaveLength(2);
    nodes.apply(done?.inverse.nodeChanges ?? []);
    expect(nodes.list()).toEqual(before);
  });

  it('knows the meta of the open transaction and commits with it', () => {
    const transactions = state().get(FlowTransactions);
    expect(transactions.openMeta()).toBeUndefined();
    const committed = transactions.transact(
      () => {
        expect(transactions.transact(() => transactions.openMeta()?.origin)).toBe('agent');
        return transactions.commit({ nodeChanges: [{ type: 'remove', id: 'none' }] });
      },
      { origin: 'agent' },
    );
    expect(committed?.meta.origin).toBe('agent');
    expect(transactions.openMeta()).toBeUndefined();
  });

  it('writes nodes and edges and asks nobody', async () => {
    const injector = state();
    const nodes = injector.get(NodesState);
    const edges = injector.get(EdgesState);
    const transactions = injector.get(FlowTransactions);
    nodes.connectArray({ value: signal(undefined), initial: signal(gridNodes(1)), write: () => undefined }).sync();
    edges.connectArray({ value: signal(undefined), initial: signal(undefined), write: () => undefined }).destroy();
    nodes.addNodes({ id: 'child', position: { x: 1, y: 1 }, data: { a: 1 } });
    nodes.changeParent('child', 'n0');
    nodes.updateNodeData('child', (node) => ({ b: node.data['a'] }));
    nodes.updateNode('child', () => ({ selected: true }));
    expect([nodes.children('n0'), nodes.selectedIds(), nodes.node('child')?.data]).toEqual([
      ['child'],
      ['child'],
      { a: 1, b: 1 },
    ]);
    nodes.changeParent('child', null);
    expect(nodes.children('n0')).toEqual([]);
    const edge = { id: 'e', source: 'n0', target: 'child' };
    edges.addEdges(edge);
    edges.updateEdgeData('e', () => ({ a: 1 }));
    edges.updateEdgeData('e', { b: 2 });
    edges.updateEdge('e', { zIndex: 3 });
    expect([edges.edge('e')?.data, edges.zIndex('e'), edges.zIndex('none')]).toEqual([{ a: 1, b: 2 }, 3, 0]);
    const connection = { source: 'n0', target: 'child', sourceHandle: null, targetHandle: null };
    expect(await transactions.beforeConnect(connection)).toBe(connection);
    expect(await transactions.beforeReconnect(edge, edge)).toBe(edge);
    expect(await transactions.beforeDelete({ nodes: [], edges: [] })).toEqual({ nodes: [], edges: [] });
    expect(transactions.isLive('n0')).toBe(false);
  });

  it('moves a viewport at once', async () => {
    const viewport = state().get(ViewportState);
    await viewport.setCenter(100, 100);
    expect(viewport.viewport()).toEqual({ x: 300, y: 200, zoom: 1 });
    await viewport.zoomBy(2);
    viewport.panBy({ x: -300, y: -200 });
    expect(viewport.screenToFlowPosition({ x: 20, y: 40 })).toEqual({ x: 10, y: 20 });
    expect(viewport.flowToScreenPosition({ x: 10, y: 20 })).toEqual({ x: 20, y: 40 });
  });
});

describe('sample driver', () => {
  it('feeds a pipeline like a mouse, a wheel and a keyboard', () => {
    const samples: (PointerSample | WheelSample | KeySample)[] = [];
    const clock = new FakeClock();
    const pipeline = fake(InputPipeline, { dispatch: (sample) => samples.push(sample) });
    const driver = new SampleDriver(pipeline, clock);
    const node = targetOf({ kind: 'node', id: 'a' }, { boundaries: ['nopan'] });
    driver.hold({ shift: true });
    driver.drag({ x: 0, y: 0 }, { x: 10, y: 20 }, node, 2);
    expect(samples).toMatchObject([
      { type: 'down', buttons: 1, target: { nodeId: 'a', noPan: true, noDrag: false } },
      { type: 'move', client: { x: 5, y: 10 }, modifiers: { shift: true } },
      { type: 'move', flow: { x: 10, y: 20 } },
      { type: 'up', buttons: 0, button: 0 },
    ]);
    driver.wheel({ y: 100 });
    driver.key('Escape');
    driver.cancel();
    expect(samples.slice(4)).toMatchObject([
      { kind: 'wheel', deltaY: 100 },
      { key: 'Escape', down: true },
      { type: 'cancel' },
    ]);
    for (const sample of samples.slice(4)) sample.preventDefault();
    expect(driver.prevented).toEqual(samples.slice(4));
  });

  it('knows what belongs to a node or an edge', () => {
    const handle = targetOf({ kind: 'handle', nodeId: 'a', handleId: null, type: 'source' });
    expect(handle.handle).toEqual({ nodeId: 'a', handleId: null, type: 'source' });
    expect(handle.owner).toEqual({ kind: 'node', id: 'a' });
    expect(targetOf({ kind: 'reconnect-anchor', edgeId: 'e', type: 'source' }).owner).toEqual({
      kind: 'edge',
      id: 'e',
    });
    expect(targetOf({ kind: 'edge', id: 'e' }).matches('.x')).toBe(false);
    expect(targetOf({ kind: 'pane' }).owner).toBeNull();
  });
});

@Component({
  selector: 'app-counting',
  imports: [WlFlow],
  template: '{{ renders.count("page") }}<div wlFlow class="flow">{{ text() }}</div>',
})
class Counting {
  readonly renders = new RenderCounter();
  readonly text = signal('one');
}

@Component({ selector: 'app-browser-only', template: '{{ width }}' })
class BrowserOnly {
  readonly width = globalThis.document.title;
}

describe('rendering', () => {
  it('counts how often a template runs', async () => {
    const { component, fixture, element } = await render(Counting);
    expect(component.renders.take()['page']).toBeGreaterThan(0);
    component.text.set('two');
    await fixture.whenStable();
    expect(element('.flow').textContent).toBe('two');
    expect(component.renders.take()).toEqual({ page: 1 });
    expect(() => element('.missing')).toThrow('Nothing matches ".missing"');
  });

  it('renders on the server and fails when a browser global is used', async () => {
    expect(await renderOnServer(Counting)).toMatch(/<div[^>]*class="wl-flow flow"[^>]*>one<\/div>/);
    await expect(renderOnServer(BrowserOnly)).rejects.toThrow();
    expect(document.title).toBe('');
  });

  it('leaves the classes of the DOM as they were, for the specs that run after it', async () => {
    const before = [Node, Element, Event, KeyboardEvent];
    await renderOnServer(Counting);
    expect([Node, Element, Event, KeyboardEvent]).toEqual(before);
    expect(document.createElement('p')).toBeInstanceOf(Node);
  });

  it('chains nodes', () => {
    expect(chainEdges(gridNodes(3))).toEqual([
      { id: 'e0', source: 'n0', target: 'n1' },
      { id: 'e1', source: 'n1', target: 'n2' },
    ]);
  });
});
