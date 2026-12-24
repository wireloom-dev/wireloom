import { Component, Injector, PLATFORM_ID, inject, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Node, NodeHandleBounds } from '@wireloom/kernel';
import { FlowEvents, NodesState, type NodeMeasurement } from '../../contracts';
import { WlFlow } from '../../flow/wl-flow';
import { FlowScope } from '../../scope/flow-scope';
import { gridNodes, renderOnServer, testNode } from '../../testing-internal';
import { DefaultNodesState } from './default-nodes-state';
import { createNodes, type NodesHarness } from './nodes-harness.test-d';
import { startNodes } from './start-nodes';

const bare = (id: string, fields: Partial<Node> = {}): Node => ({ id, position: { x: 0, y: 0 }, data: {}, ...fields });

const boundsAt = (nodeId: string, x: number): NodeHandleBounds => ({
  source: [{ id: null, nodeId, type: 'source', position: 'right', x, y: 0, width: 4, height: 4 }],
  target: null,
});

const measurement = (id: string, width: number, height = 40): NodeMeasurement => ({
  id,
  dimensions: { width, height },
  handles: boundsAt(id, width),
});

/** What `FlowMeasurer` does with a pass: the state first, then the application. */
function measure({ state, transactions }: NodesHarness, ...measurements: NodeMeasurement[]): void {
  const nodeChanges = measurements.flatMap(({ id, dimensions }) =>
    dimensions && state.node(id)?.measured?.width !== dimensions.width
      ? [{ id, type: 'dimensions' as const, dimensions }]
      : [],
  );
  state.setMeasurements(measurements);
  if (nodeChanges.length > 0) transactions.commit({ nodeChanges }, { origin: 'api', label: 'measure' });
}

describe('measured values (US-101-07)', () => {
  it('belong to the id: a new object keeps them', () => {
    const harness = createNodes([bare('a')]);
    const { state, array } = harness;
    measure(harness, measurement('a', 100));
    array.set([bare('a', { type: 'new' })]);
    expect(state.node('a')?.type).toBe('new');
    expect(state.measured('a')).toEqual({ width: 100, height: 40 });
    expect(state.handles('a')).toEqual(boundsAt('a', 100));
    expect(state.geometry('a')?.dimensions).toEqual({ width: 100, height: 40 });
    expect(state.internalNode('a')?.measured).toEqual({ width: 100, height: 40 });
    expect(state.nodesInitialized()).toBe(true);
  });

  it('go with the node', () => {
    const harness = createNodes([bare('a')]);
    const { state } = harness;
    measure(harness, measurement('a', 100));
    state.setNodes([]);
    state.setNodes([bare('a')]);
    expect([state.measured('a'), state.handles('a')]).toEqual([undefined, undefined]);
  });

  it('are mirrored into the node and reported as a dimension change', () => {
    const harness = createNodes([bare('a')]);
    const { array, emitted } = harness;
    const [mine] = array() ?? [];
    measure(harness, measurement('a', 100));
    expect(emitted).toEqual([[{ id: 'a', type: 'dimensions', dimensions: { width: 100, height: 40 } }]]);
    expect(array()?.[0]?.measured).toEqual({ width: 100, height: 40 });
    expect(mine).not.toHaveProperty('measured');
  });

  it('are there in a controlled flow whose application ignores every change', () => {
    const harness = createNodes([bare('a'), bare('b')], {}, 'controlled');
    const { state, array, emitted } = harness;
    measure(harness, measurement('a', 100), measurement('b', 50));
    expect(emitted[0]).toHaveLength(2);
    expect(state.node('a')?.measured).toBeUndefined();
    expect(state.nodesInitialized()).toBe(true);
    expect(state.geometry('b')?.dimensions).toEqual({ width: 50, height: 40 });
    expect(state.handles('b')).toEqual(boundsAt('b', 50));
    array.set([bare('a', { selected: true }), bare('b')]);
    expect(state.measured('a')).toEqual({ width: 100, height: 40 });
    expect(state.nodesInitialized()).toBe(true);
  });

  it('survive an application that replaces its nodes while they are measured', () => {
    // Upstream's example MeasurementRace: every change is answered with new nodes without sizes.
    const harness = createNodes([bare('a'), bare('b')]);
    const { state, array, injector } = harness;
    let round = 0;
    injector.get(FlowEvents).on('nodeChanges', () => {
      round += 1;
      array.set(['a', 'b', 'c'].map((id) => bare(id, { data: { round } })));
    });
    measure(harness, measurement('a', 100));
    measure(harness, measurement('b', 50));
    array.set(['a', 'b', 'c'].map((id) => bare(id, { data: { round: 'last' } })));
    expect(state.nodesInitialized()).toBe(false);
    measure(harness, measurement('c', 25));
    TestBed.tick();
    expect(['a', 'b', 'c'].map((id) => state.measured(id)?.width)).toEqual([100, 50, 25]);
    expect(state.nodesInitialized()).toBe(true);
  });

  it('keep their identity when they are the same, and nobody hears of it', () => {
    const harness = createNodes([bare('a'), bare('b')]);
    const { state, written } = harness;
    measure(harness, measurement('a', 100));
    state.takeChangedIds();
    const look = () => [state.measured('a'), state.handles('a'), state.geometry('a'), state.internalNode('a')];
    const before = look();
    const epoch = state.geometryEpoch();
    const { length } = written;
    measure(harness, measurement('a', 100));
    look().forEach((value, index) => {
      expect(value).toBe(before[index]);
    });
    expect(state.geometryEpoch()).toBe(epoch);
    expect(state.takeChangedIds()).toEqual([]);
    expect(written).toHaveLength(length);

    // Handles alone move no node, but the end points of its edges.
    state.setMeasurements([{ id: 'a', handles: boundsAt('a', 7) }]);
    expect(state.handles('a')).toEqual(boundsAt('a', 7));
    expect(state.geometryEpoch()).toBe(epoch + 1);
    expect(state.takeChangedIds()).toEqual(['a']);
    expect(state.measured('a')).toBe(before[0]);
  });

  it('are ignored for a node that is not there', () => {
    const { state } = createNodes([bare('a')]);
    state.setMeasurements([measurement('gone', 5)]);
    expect(state.measured('gone')).toBeUndefined();
  });

  it('follow a resize and its undo before the browser has measured again', () => {
    const { state, transactions } = createNodes([
      bare('a', { width: 100, height: 40, measured: { width: 100, height: 40 } }),
    ]);
    state.setMeasurements([measurement('a', 100)]);
    const resize = transactions.commit({
      nodeChanges: [{ id: 'a', type: 'dimensions', dimensions: { width: 200, height: 80 }, setAttributes: true }],
    });
    expect(state.node('a')).toMatchObject({ width: 200, measured: { width: 200, height: 80 } });
    expect(state.measured('a')).toEqual({ width: 200, height: 80 });
    transactions.commit(resize?.inverse ?? {}, { origin: 'history' });
    expect(state.measured('a')).toEqual({ width: 100, height: 40 });
    expect(state.geometry('a')?.dimensions).toEqual({ width: 100, height: 40 });
  });

  it('are not replaced by an older copy in the array of the application', () => {
    const harness = createNodes([bare('a')], {}, 'one-way');
    measure(harness, measurement('a', 100));
    measure(harness, measurement('a', 200));
    harness.array.set([bare('a', { type: 'late', measured: { width: 100, height: 40 } })]);
    expect(harness.state.measured('a')).toEqual({ width: 200, height: 40 });
  });
});

describe('sizes and handles from the data (US-105-07)', () => {
  it('are width and height, then the initial ones; a measured size wins', () => {
    const { state } = createNodes([
      bare('sized', { width: 10, height: 20, initialWidth: 1, initialHeight: 2 }),
      bare('initial', { initialWidth: 30, initialHeight: 40 }),
      bare('saved', { width: 1, height: 1, measured: { width: 50, height: 60 } }),
      bare('nothing'),
    ]);
    const size = (id: string) => state.geometry(id)?.dimensions;
    expect(size('sized')).toEqual({ width: 10, height: 20 });
    expect(size('initial')).toEqual({ width: 30, height: 40 });
    expect(size('saved')).toEqual({ width: 50, height: 60 });
    expect(size('nothing')).toEqual({ width: 0, height: 0 });
    // Declared is not measured.
    expect(state.measured('sized')).toBeUndefined();
    expect(state.measured('saved')).toEqual({ width: 50, height: 60 });
    state.setMeasurements([measurement('sized', 77, 88)]);
    expect(size('sized')).toEqual({ width: 77, height: 88 });
  });

  it('are the handles of the node until the browser finds others', () => {
    const { state, array } = createNodes([
      bare('a', { handles: [{ id: 'out', type: 'source', position: 'right', x: 5, y: 6 }] }),
      bare('b'),
    ]);
    const declared = state.handles('a');
    expect(declared).toEqual({
      source: [{ id: 'out', nodeId: 'a', type: 'source', position: 'right', x: 5, y: 6, width: 1, height: 1 }],
      target: [],
    });
    expect(state.handles('b')).toBeUndefined();
    array.update((nodes) => nodes?.map((node) => ({ ...node, selected: true })));
    expect(state.node('a')?.selected).toBe(true);
    expect(state.handles('a')).toBe(declared);
    state.setMeasurements([{ id: 'a', handles: boundsAt('a', 1) }]);
    expect(state.handles('a')).toEqual(boundsAt('a', 1));
  });

  it('are the same on the server, which has nothing to measure', async () => {
    @Component({ selector: 'app-place', template: '{{ text() }}' })
    class Place {
      private readonly nodes = inject(NodesState);
      protected readonly text = signal('');
      constructor() {
        const array = signal(gridNodes(2));
        this.nodes.connectArray({ value: array, initial: signal(undefined), write: () => undefined }).sync();
        this.text.set(
          JSON.stringify([
            this.nodes.geometry('n1')?.positionAbsolute,
            this.nodes.geometry('n1')?.dimensions,
            this.nodes.handles('n1')?.source?.length,
          ]),
        );
      }
    }
    @Component({ selector: 'app-served', imports: [Place, WlFlow], template: '<div wlFlow><app-place /></div>' })
    class Served {}
    const html = await renderOnServer(Served);
    expect(html).toContain('[{"x":150,"y":0},{"width":100,"height":40},1]');
  });
});

describe('the server (US-101-12)', () => {
  it('gets a service that attaches nothing and schedules nothing', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    vi.stubGlobal('ngServerMode', true);
    const scope = new FlowScope(TestBed.inject(Injector));
    const spies = [
      ...(['setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame'] as const).map((name) =>
        vi.spyOn(globalThis, name),
      ),
      vi.spyOn(EventTarget.prototype, 'addEventListener'),
    ];
    const state = scope.injector.get(NodesState);
    runInInjectionContext(scope.injector, startNodes);
    expect(state).toBeInstanceOf(DefaultNodesState);
    expect(state.ids()).toEqual([]);
    scope.destroy();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});

describe('nodesInitialized (US-101-10)', () => {
  const start = (nodes: readonly Node[]) => {
    const harness = createNodes(nodes);
    let fired = 0;
    harness.injector.get(FlowEvents).on('nodesInitialized', () => {
      fired += 1;
    });
    runInInjectionContext(harness.injector, startNodes);
    return {
      ...harness,
      harness,
      fired: () => {
        TestBed.tick();
        return fired;
      },
    };
  };

  it('is false without nodes and with one that is not measured; hidden ones do not count', () => {
    const { state } = createNodes();
    expect(state.nodesInitialized()).toBe(false);
    state.addNodes([bare('a'), bare('hidden', { hidden: true })]);
    expect(state.nodesInitialized()).toBe(false);
    state.setMeasurements([measurement('a', 1)]);
    expect(state.nodesInitialized()).toBe(true);
    state.updateNode('hidden', { hidden: false });
    expect(state.nodesInitialized()).toBe(false);
    state.setNodes((nodes) => nodes.filter(({ id }) => id === 'a'));
    expect(state.nodesInitialized()).toBe(true);
    state.setNodes([]);
    expect(state.nodesInitialized()).toBe(false);
  });

  it('fires each time the nodes are measured, again after one was added', () => {
    const { harness, state, fired } = start([bare('a'), bare('b')]);
    expect(fired()).toBe(0);
    measure(harness, measurement('a', 1));
    expect(fired()).toBe(0);
    measure(harness, measurement('b', 1));
    expect(fired()).toBe(1);
    measure(harness, measurement('b', 2));
    state.updateNode('a', { type: 'x' });
    expect(fired()).toBe(1);
    state.addNodes(bare('c'));
    expect(fired()).toBe(1);
    measure(harness, measurement('c', 1));
    expect(fired()).toBe(2);
  });

  it('fires also when a node was added and measured before anybody looked', () => {
    const { harness, state, fired } = start([bare('a')]);
    measure(harness, measurement('a', 1));
    expect(fired()).toBe(1);
    state.addNodes(bare('b'));
    measure(harness, measurement('b', 1));
    expect(fired()).toBe(2);
  });

  it('fires for nodes that come with their measured size', () => {
    const { fired, transactions, state } = start(
      gridNodes(2).map((node) => ({ ...node, measured: { width: 1, height: 1 } })),
    );
    expect(fired()).toBe(1);
    // A draft is not a state that was reached.
    transactions.transact(() => {
      state.addNodes(bare('x'));
      transactions.commit({ nodeChanges: [{ id: 'x', type: 'remove' }] });
    });
    expect(fired()).toBe(1);
  });
});

describe('expandParent (US-101-03)', () => {
  const family = (): Node[] => [
    testNode('parent', 0, 0, { width: 100, height: 100 }),
    bare('child', { parentId: 'parent', position: { x: 50, y: 50 }, expandParent: true }),
    bare('other', { parentId: 'parent', position: { x: 10, y: 10 } }),
  ];

  it('grows the parent in the transaction that brings the size', () => {
    const harness = createNodes(family());
    const { state, committed, transactions } = harness;
    measure(harness, measurement('child', 200, 100));
    expect(state.node('parent')).toMatchObject({ width: 250, height: 150 });
    expect(state.geometry('parent')?.dimensions).toEqual({ width: 250, height: 150 });
    expect(committed).toHaveLength(1);
    transactions.commit(committed[0]?.inverse ?? {}, { origin: 'history' });
    expect(state.node('parent')).toMatchObject({ width: 100, height: 100 });
  });

  it('moves the parent and its other children for a child that sticks out at the top left', () => {
    const nodes = family().map((node) => (node.id === 'child' ? { ...node, position: { x: -20, y: -10 } } : node));
    const harness = createNodes(nodes);
    const { state } = harness;
    const before = state.geometry('other')?.positionAbsolute;
    measure(harness, measurement('child', 30, 30));
    expect(state.node('parent')?.position).toEqual({ x: -20, y: -10 });
    expect(state.geometry('other')?.positionAbsolute).toEqual(before);
  });

  it('asks for the internal node only of a node that may grow its parent', () => {
    const harness = createNodes(family());
    const internalNode = vi.spyOn(harness.state, 'internalNode');
    measure(harness, measurement('parent', 100, 100), measurement('other', 30, 30));
    expect(internalNode).not.toHaveBeenCalled();
    measure(harness, measurement('child', 30, 30));
    expect(internalNode).toHaveBeenCalledWith('child');
  });

  it('does nothing without the flag, for a child that fits, and for a resize', () => {
    const harness = createNodes(family());
    const { state, transactions } = harness;
    measure(harness, measurement('other', 500, 500));
    measure(harness, measurement('child', 10, 10));
    transactions.commit({
      nodeChanges: [{ id: 'child', type: 'dimensions', dimensions: { width: 900, height: 900 }, setAttributes: true }],
    });
    expect(state.node('parent')).toMatchObject({ width: 100, height: 100 });
  });
});
