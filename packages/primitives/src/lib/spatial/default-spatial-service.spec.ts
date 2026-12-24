import { computed, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  GridIndex,
  LinearIndex,
  Position,
  getClosestHandle,
  getIntersectingNodes,
  isNodeIntersecting,
  type EdgePathFn,
  type Node,
  type NodeHandleBounds,
} from '@wireloom/kernel';
import { withEdgePaths } from '../config';
import { SpatialService, ViewportState } from '../contracts';
import { chainEdges, gridNodes, provideFake, testNode } from '../testing-internal';
import { SPATIAL_INDEX_FACTORY } from '../tokens';
import { CountedIndexes, createSpatial } from './spatial-harness.test-d';
import { startSpatial } from './start-spatial';

const culled = { onlyRenderVisibleElements: signal(true).asReadonly() };
const dimensions = { width: 100, height: 40 };

/** What the measurer finds: a source at the bottom. */
const measured = (nodeId: string, x = 49): NodeHandleBounds => ({
  source: [{ id: null, nodeId, type: 'source', position: Position.Bottom, x, y: 38, width: 2, height: 2 }],
  target: null,
});
/** A node that knows its size and not its handles, so it has to be rendered once. */
const unmeasured = (id: string, x: number, y: number, fields: Partial<Node> = {}): Node => {
  const node = testNode(id, x, y, fields);
  delete node.handles;
  return node;
};

describe('nodes in view (US-106-01)', () => {
  it('are all nodes by default, and the ones with a part in view with the option', () => {
    const list = [
      testNode('in', 0, 0),
      testNode('part', -90, -30),
      testNode('touching', 800, 0),
      testNode('out', 900, 0),
    ];
    const option = signal(false);
    const { spatial, viewport } = createSpatial(list, [], { onlyRenderVisibleElements: option });
    expect(spatial.visibleNodeIds()).toEqual(['in', 'part', 'touching', 'out']);
    option.set(true);
    expect(spatial.visibleNodeIds()).toEqual(['in', 'part']);
    viewport.viewport.set({ x: -900, y: 0, zoom: 1 });
    expect(spatial.visibleNodeIds()).toEqual(['out']);
    viewport.viewport.set({ x: 0, y: 0, zoom: 0.5 });
    expect(spatial.visibleNodeIds()).toEqual(['in', 'part', 'touching', 'out']);
    option.set(false);
    expect(spatial.visibleNodeIds()).toEqual(['in', 'part', 'touching', 'out']);
  });

  it('have a node that is not measured, until it is, also when its size was known before', () => {
    const { spatial, nodes } = createSpatial([unmeasured('far', 5000, 0), unmeasured('near', 0, 0)], [], culled);
    expect(spatial.visibleNodeIds()).toEqual(['far', 'near']);
    nodes.setMeasurements([
      { id: 'far', dimensions, handles: measured('far') },
      { id: 'near', dimensions, handles: measured('near') },
    ]);
    expect(spatial.visibleNodeIds()).toEqual(['near']);
  });

  it('keep a node while it is dragged, also when only `dragging` changes in the end', () => {
    const { spatial, transactions, nodes } = createSpatial([testNode('a', 0, 0), testNode('b', 0, 100)], [], culled);
    expect(spatial.visibleNodeIds()).toEqual(['a', 'b']);
    const drag = transactions.begin({ label: 'drag' });
    const position = { x: 5000, y: 0 };
    drag.update({ nodeChanges: [{ type: 'position', id: 'a', position, dragging: true }] });
    expect(spatial.visibleNodeIds()).toEqual(['a', 'b']);
    drag.update({ nodeChanges: [{ type: 'position', id: 'a', position, dragging: false }] });
    drag.commit();
    expect(nodes.node('a')?.dragging).toBe(false);
    expect(spatial.visibleNodeIds()).toEqual(['b']);
    expect(spatial.nodesIn({ x: 0, y: 0, width: 800, height: 600 }, true)).toEqual(['b']);
  });

  it('have no hidden node, and are in the order of the list', () => {
    const { spatial, nodes, transactions } = createSpatial(gridNodes(4), [], culled);
    expect(spatial.visibleNodeIds()).toEqual(['n0', 'n1', 'n2', 'n3']);
    nodes.updateNode('n1', { hidden: true });
    expect(spatial.visibleNodeIds()).toEqual(['n0', 'n2', 'n3']);
    nodes.setNodes((list) => [...list].reverse());
    nodes.updateNode('n1', { hidden: false });
    expect(spatial.visibleNodeIds()).toEqual(['n3', 'n2', 'n1', 'n0']);
    transactions.commit({ nodeChanges: [{ type: 'add', id: 'new', item: testNode('new', 10, 10), index: 1 }] });
    expect(spatial.visibleNodeIds()).toEqual(['n3', 'new', 'n2', 'n1', 'n0']);
  });

  it('are the ones without a measurement while the container has no size, as upstream', () => {
    const { spatial, viewport } = createSpatial([testNode('a', 0, 0), unmeasured('b', 0, 0)], [], culled);
    viewport.setSize({ width: 0, height: 0 });
    expect(spatial.visibleNodeIds()).toEqual(['b']);
    expect(spatial.visibleEdgeIds()).toEqual([]);
  });
});

describe('edges in view (US-106-01)', () => {
  it('are the ones whose two nodes have a box around them that is', () => {
    const { spatial, edges } = createSpatial(
      [testNode('left', -500, 0), testNode('right', 1500, 0), testNode('above', -500, -500)],
      [
        { id: 'across', source: 'left', target: 'right' },
        { id: 'outside', source: 'left', target: 'above' },
        { id: 'broken', source: 'left', target: 'gone' },
      ],
      culled,
    );
    expect(spatial.visibleNodeIds()).toEqual([]);
    expect(spatial.visibleEdgeIds()).toEqual(['across']);
    edges.updateEdge('across', { hidden: true });
    expect(spatial.visibleEdgeIds()).toEqual(['across']);
    expect(spatial.edgesIn({ x: 0, y: 0, width: 800, height: 600 })).toEqual([]);
  });

  it('leave out an edge that curves out of that box, as upstream', () => {
    // The target is above the source, so the line leaves downwards and comes back around the nodes.
    const { spatial, viewport } = createSpatial(
      [testNode('a', 0, 400), testNode('b', 0, 0)],
      [{ id: 'e', source: 'a', target: 'b' }],
      culled,
    );
    viewport.viewport.set({ x: 0, y: -445, zoom: 1 });
    expect(spatial.edgesAt({ x: 50, y: 455 }, 2)).toEqual(['e']);
    expect(spatial.visibleEdgeIds()).toEqual([]);
  });

  it('have an edge as soon as its node is there, in the order of the list', () => {
    const { spatial, nodes, edges } = createSpatial(
      [testNode('a', 0, 0), testNode('b', 0, 100)],
      [
        { id: 'waiting', source: 'a', target: 'c' },
        { id: 'ab', source: 'a', target: 'b' },
      ],
      culled,
    );
    expect(spatial.visibleEdgeIds()).toEqual(['ab']);
    nodes.addNodes(testNode('c', 0, 200));
    expect(spatial.visibleEdgeIds()).toEqual(['waiting', 'ab']);
    edges.setEdges((list) => [...list].reverse());
    expect(spatial.visibleEdgeIds()).toEqual(['ab', 'waiting']);
    nodes.setNodes((list) => list.filter(({ id }) => id !== 'b'));
    expect(spatial.visibleEdgeIds()).toEqual(['waiting']);
  });
});

describe('questions (US-106-03)', () => {
  const area = { x: -10, y: -10, width: 120, height: 80 };

  it('nodes in a rectangle, partly or completely', () => {
    const { spatial, nodes } = createSpatial([
      testNode('in', 0, 0),
      testNode('partly', 50, 50),
      testNode('out', 500, 0),
    ]);
    expect(spatial.nodesIn(area)).toEqual(['in']);
    expect(spatial.nodesIn(area, true)).toEqual(['in', 'partly']);
    nodes.updateNode('in', { hidden: true });
    expect(spatial.nodesIn(area, true)).toEqual(['partly']);
  });

  it('nodes at a point, the topmost first', () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => testNode(id, 0, 0, { zIndex: id === 'b' ? 1 : 0 }));
    const { spatial, nodes } = createSpatial(list);
    expect(spatial.nodesAt({ x: 10, y: 10 })).toEqual(['b', 'd', 'c', 'a']);
    nodes.updateNode('a', { selected: true });
    nodes.updateNode('c', { hidden: true });
    expect(spatial.nodesAt({ x: 10, y: 10 })).toEqual(['a', 'b', 'd']);
    expect(spatial.nodesAt({ x: 500, y: 10 })).toEqual([]);
  });

  it('handles near a point, the nearest first, with their centre', () => {
    const { spatial, nodes } = createSpatial([
      testNode('a', 0, 0),
      testNode('b', 0, 100),
      unmeasured('c', 0, 0),
      testNode('d', 0, 0, { handles: [] }),
    ]);
    const near = (y: number, radius: number) =>
      spatial.handlesNear({ x: 50, y }, radius).map(({ nodeId, type, x, y }) => [nodeId, type, x, y]);
    expect(near(60, 40)).toEqual([['a', 'source', 50, 39]]);
    expect(near(70, 31)).toEqual([
      ['a', 'source', 50, 39],
      ['b', 'target', 50, 101],
    ]);
    expect(near(71, 32)[0]?.[0]).toBe('b');
    nodes.updateNode('b', { hidden: true });
    expect(near(70, 31)).toEqual([['a', 'source', 50, 39]]);
    nodes.updateNode('a', { position: { x: 0, y: 1000 } });
    expect(near(70, 31)).toEqual([]);
  });

  it('nodes that intersect, and the closest handle, with the functions of the kernel', () => {
    const { spatial, nodes } = createSpatial([testNode('a', 0, 0), testNode('b', 50, 20), testNode('c', 500, 0)]);
    const intersecting = (id: string) => getIntersectingNodes(spatial.nodeIndex, { id }).map((node) => node.id);
    expect(intersecting('a')).toEqual(['b']);
    expect(isNodeIntersecting(spatial.nodeIndex, { id: 'c' }, area)).toBe(false);
    const from = { nodeId: 'a', type: 'source' } as const;
    expect(getClosestHandle(spatial.nodeIndex, { x: 550, y: 5 }, 20, from)?.nodeId).toBe('c');
    nodes.updateNode('c', { position: { x: 90, y: 0 } });
    expect(intersecting('a')).toEqual(['b', 'c']);
  });

  it('finds the nodes in the index as they are now', () => {
    const { spatial, nodes } = createSpatial([testNode('a', 0, 0), unmeasured('b', 9000, 0)]);
    const index = spatial.nodeIndex;
    nodes.updateNode('a', { selectable: false, data: { label: 'new' } });
    expect(index.get('a')?.value).toMatchObject({ selectable: false, data: { label: 'new' } });
    nodes.setMeasurements([{ id: 'b', dimensions, handles: measured('b') }]);
    expect(index.get('b')?.value.internals.handleBounds).toEqual(measured('b'));
    expect(spatial.nodesIn(area, true)).toEqual(['a']);
    // Whoever keeps an index past a removal still finds a node.
    nodes.setNodes([]);
    expect(index.get('a')?.value.internals.positionAbsolute).toEqual({ x: 0, y: 0 });
    expect(spatial.nodeIndex.get('a')).toBeUndefined();
  });

  it('takes over an array that nobody has delivered', () => {
    const { spatial, own } = createSpatial([testNode('a', 0, 0)]);
    expect(spatial.nodesIn(area)).toEqual(['a']);
    own.nodes.set([testNode('b', 0, 0), testNode('c', 0, 100)]);
    expect(spatial.nodesIn(area)).toEqual(['b']);
    own.edges.set([{ id: 'e', source: 'b', target: 'c' }]);
    expect(spatial.edgesIn(area)).toEqual(['e']);
  });

  it('can be followed, and takes no array over inside a computed', () => {
    const { spatial, nodes, own } = createSpatial([testNode('a', 0, 0)]);
    const answer = computed(() => [...spatial.nodesIn(area), ...spatial.edgesIn(area)]);
    expect(answer()).toEqual(['a']);
    nodes.updateNode('a', { position: { x: 500, y: 0 } });
    expect(answer()).toEqual([]);
    nodes.updateNode('a', { position: { x: 0, y: 0 } });
    own.nodes.set([testNode('b', 0, 0)]);
    expect(answer()).toEqual(['a']);
    expect(spatial.nodesIn(area)).toEqual(['b']);
    expect(answer()).toEqual(['b']);
  });
});

describe('edges at a point (US-106-03)', () => {
  const pair = [testNode('a', 0, 0), testNode('b', 300, 200)];
  const edge = (id: string, fields = {}) => ({ id, source: 'a', target: 'b', ...fields });

  it('are found by their line, within the tolerance', () => {
    const { spatial } = createSpatial(pair, [edge('straight', { type: 'straight' })]);
    // From (50, 40) to (350, 200).
    expect(spatial.edgesAt({ x: 200, y: 120 }, 0)).toEqual(['straight']);
    expect(spatial.edgesAt({ x: 200, y: 130 }, 5)).toEqual([]);
    expect(spatial.edgesAt({ x: 200, y: 130 }, 10)).toEqual(['straight']);
    expect(spatial.edgesAt({ x: 100, y: 200 }, 10)).toEqual([]);
  });

  it('are the topmost first, without hidden and broken ones', () => {
    const type = { type: 'straight' };
    const { spatial, edges } = createSpatial(pair, [
      edge('low', type),
      edge('high', { ...type, zIndex: 3 }),
      edge('late', type),
      edge('hidden', { ...type, hidden: true }),
      { id: 'broken', source: 'a', target: 'x' },
      edge('no handle', { ...type, sourceHandle: 'x' }),
    ]);
    expect(spatial.edgesAt({ x: 200, y: 120 }, 1)).toEqual(['high', 'late', 'low']);
    edges.updateEdge('low', { selected: true });
    expect(spatial.edgesAt({ x: 200, y: 120 }, 1)).toEqual(['low', 'high', 'late']);
  });

  it('follow the type, the path options and the defaults of the flow', () => {
    const defaults = signal({});
    const { spatial, edges, nodes } = createSpatial(
      // The source is at the right of `b` and the line goes 200 further to the right.
      [testNode('a', 0, 0), testNode('b', 0, 300)],
      [edge('e'), edge('other', { type: 'straight' })],
      { defaultEdgeOptions: defaults, ...culled },
    );
    expect(spatial.visibleEdgeIds()).toEqual(['e', 'other']);
    const right = { x: 50, y: 260 };
    expect(spatial.edgesAt(right, 1)).toEqual(['other', 'e']);
    // A line that leaves the box around the nodes by 150.
    nodes.updateNode('b', { position: { x: 0, y: -300 } });
    const below = { x: 50, y: 190 };
    expect(spatial.edgesAt(below, 1)).toEqual([]);
    edges.updateEdge('e', { type: 'step', pathOptions: { offset: 150 } });
    expect(spatial.edgesAt(below, 1)).toEqual(['e']);
    edges.updateEdge('other', { type: undefined });
    defaults.set({ type: 'step', pathOptions: { offset: 150 } });
    expect(edges.edge('other')?.type).toBeUndefined();
    edges.setEdges([edge('new'), edge('newer')]);
    expect(spatial.edgesAt(below, 1)).toEqual(['newer', 'new']);
    defaults.set({});
    expect(spatial.edgesAt(below, 1)).toEqual([]);
    expect(spatial.visibleEdgeIds()).toEqual(['new', 'newer']);
  });

  it('use the path functions of the application, and draw an unknown type like the default one', () => {
    const elbow: EdgePathFn = ({ sourceX, sourceY, targetX, targetY }) => [
      `M${String(sourceX)},${String(sourceY)} L${String(targetX)},${String(sourceY)} L${String(targetX)},${String(targetY)}`,
      0,
      0,
      0,
      0,
    ];
    const arc: EdgePathFn = () => ['M0,0 A5,5 0 0 1 300,200', 0, 0, 0, 0];
    const { spatial } = createSpatial(
      pair,
      [
        edge('elbow', { type: 'elbow' }),
        edge('arc', { type: 'arc' }),
        edge('unknown', { type: 'toString' }),
        edge('plain'),
      ],
      {},
      withEdgePaths({ elbow, arc }).providers,
    );
    expect(spatial.edgesAt({ x: 350, y: 45 }, 5)).toEqual(['elbow']);
    // Straight down at first, as the default does.
    expect(spatial.edgesAt({ x: 50, y: 45 }, 1)).toEqual(['plain', 'unknown']);
    expect(spatial.edgesIn({ x: 0, y: 0, width: 10, height: 10 })).toHaveLength(4);
  });
});

describe('the indexes (US-106-04, US-106-05, US-106-06)', () => {
  const area = { x: 0, y: 0, width: 10, height: 10 };

  it('are made by the first question that needs them', () => {
    const counted = new CountedIndexes();
    const list = gridNodes(20);
    const { spatial, nodes, transactions, viewport } = createSpatial(list, chainEdges(list), {}, counted.provider);
    // A flow without culling, a connection or a marquee: rendered, panned and dragged.
    const drag = transactions.begin({});
    for (let x = 0; x < 10; x++) {
      viewport.panBy({ x: 1, y: 1 });
      drag.update({ nodeChanges: [{ type: 'position', id: 'n3', position: { x, y: 0 }, dragging: true }] });
      expect([spatial.visibleNodeIds().length, spatial.visibleEdgeIds().length]).toEqual([20, 19]);
    }
    drag.commit();
    nodes.updateNode('n4', { selected: true });
    expect(counted.made).toBe(0);

    spatial.nodesIn(area);
    expect(spatial.nodesAt(area)).toEqual(['n0']);
    expect(counted.made).toBe(1);
    spatial.handlesNear(area, 10);
    expect(counted.made).toBe(2);
    spatial.edgesIn(area);
    spatial.edgesAt(area, 10);
    expect(counted.made).toBe(3);
  });

  it('get one new entry for a node that is dragged, and one for each of its edges', () => {
    const counted = new CountedIndexes();
    const list = gridNodes(1000);
    const { spatial, transactions } = createSpatial(list, chainEdges(list), culled, counted.provider);
    const ask = () => [spatial.visibleNodeIds(), spatial.visibleEdgeIds(), spatial.handlesNear(area, 10)];
    ask();
    expect(counted.take()).toEqual({ written: [[], [], []], loads: 3 });
    const drag = transactions.begin({ label: 'drag' });
    for (let x = 1; x <= 5; x++) {
      drag.update({ nodeChanges: [{ type: 'position', id: 'n500', position: { x, y: 0 }, dragging: true }] });
      ask();
      expect(counted.take()).toEqual({ written: [['n500'], ['e499', 'e500'], ['n500']], loads: 0 });
    }
    // Steps nobody asks after cost one entry together.
    for (let x = 1; x <= 5; x++) {
      drag.update({ nodeChanges: [{ type: 'position', id: 'n7', position: { x, y: 0 }, dragging: true }] });
    }
    drag.rollback();
    ask();
    expect(counted.take().written[0]?.sort()).toEqual(['n500', 'n7']);
    ask();
    expect(counted.take()).toEqual({ written: [[], [], []], loads: 0 });
  });

  it('get new entries for the children of a node that moves', () => {
    const counted = new CountedIndexes();
    const { spatial, nodes } = createSpatial(
      [testNode('group', 0, 0), testNode('child', 10, 10, { parentId: 'group' }), testNode('other', 0, 0)],
      [],
      {},
      counted.provider,
    );
    expect(spatial.nodesIn({ x: 1000, y: 0, width: 500, height: 500 })).toEqual([]);
    nodes.updateNode('group', { position: { x: 1000, y: 0 } });
    expect(spatial.nodesIn({ x: 1000, y: 0, width: 500, height: 500 })).toEqual(['group', 'child']);
    expect(counted.take()).toEqual({ written: [['group', 'child']], loads: 1 });
  });

  it('work out the line of one edge when one edge is written', () => {
    const counted = new CountedIndexes();
    const list = gridNodes(100);
    const { spatial, edges } = createSpatial(list, chainEdges(list), {}, counted.provider);
    spatial.edgesAt(area, 5);
    edges.updateEdge('e50', { selected: true });
    counted.take();
    spatial.edgesAt(area, 5);
    expect(counted.take()).toEqual({ written: [['e50']], loads: 0 });
    // The boxes of an index that had no lines are looked at once more.
    spatial.edgesAt(area, 5);
    expect(counted.take()).toEqual({ written: [[]], loads: 0 });
  });

  it.each([
    ['LinearIndex', () => new LinearIndex<never>()],
    ['GridIndex', () => new GridIndex<never>()],
  ])('come from the factory: %s', (_, make) => {
    let made = 0;
    const factory = () => {
      made += 1;
      return make();
    };
    const { spatial } = createSpatial(gridNodes(20), [], culled, {
      provide: SPATIAL_INDEX_FACTORY,
      useValue: factory,
    });
    expect(spatial.visibleNodeIds()).toHaveLength(12);
    expect(made).toBe(1);
  });

  it('leave a service of the application alone when the flow ends', () => {
    const own = provideFake(SpatialService);
    const { injector } = createSpatial([], [], {}, own);
    runInInjectionContext(injector, startSpatial);
    expect(() => {
      TestBed.resetTestingModule();
    }).not.toThrow();
  });
});

describe('the lists (US-106-02)', () => {
  it('are the same objects while the same elements are in view', () => {
    const list = gridNodes(100);
    const { spatial, viewport, nodes, transactions } = createSpatial(list, chainEdges(list), culled);
    const before = [spatial.visibleNodeIds(), spatial.visibleEdgeIds()] as const;
    // Six columns of nodes, 150 apart and 100 wide.
    expect(before[0]).toHaveLength(36);
    let panned = 0;
    for (; panned < 40; panned++) {
      viewport.panBy({ x: -1, y: 0 });
      expect(spatial.visibleNodeIds()).toBe(before[0]);
      expect(spatial.visibleEdgeIds()).toBe(before[1]);
    }
    nodes.updateNode('n0', { selected: true });
    transactions.commit({ nodeChanges: [{ type: 'position', id: 'n0', position: { x: 5, y: 0 } }] });
    expect(spatial.visibleNodeIds()).toBe(before[0]);
    viewport.panBy({ x: -70, y: 0 });
    expect(spatial.visibleNodeIds()).not.toBe(before[0]);
    expect(spatial.visibleNodeIds()).not.toContain('n0');
  });

  it('are the lists of the states without the option', () => {
    const { spatial, nodes, edges, injector } = createSpatial(gridNodes(3), chainEdges(gridNodes(3)));
    expect(spatial.visibleNodeIds()).toBe(nodes.ids());
    expect(spatial.visibleEdgeIds()).toBe(edges.ids());
    expect(injector.get(ViewportState).size()).toEqual({ width: 800, height: 600 });
  });
});
