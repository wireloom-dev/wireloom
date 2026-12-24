import { TestBed } from '@angular/core/testing';
import { computed, effect, signal } from '@angular/core';
import {
  infiniteExtent,
  resolveNodeGeometry,
  type CoordinateExtent,
  type Node,
  type NodeOrigin,
} from '@wireloom/kernel';
import { gridNodes, nestedNodes, testNode } from '../../testing-internal';
import { WatchedNodes, createNodes } from './nodes-harness.test-d';

const codes = (reported: readonly string[]): string[] => reported.map((line) => line.slice(0, 3));

describe('the cost of a write (US-101-01, US-101-12)', () => {
  /** Ten thousand nodes; `n5` is in `n0`, `n6` is in `n5`. */
  function large() {
    const watched = new WatchedNodes();
    const nodes = gridNodes(10_000).map((node) => {
      const parentId = { n5: 'n0', n6: 'n5' }[node.id];
      return watched.watch(parentId ? { ...node, parentId } : node);
    });
    const harness = createNodes(nodes);
    watched.take();
    return { ...harness, watched };
  }

  it('evaluates the geometry of the moved node and of its read descendants, and of no other', () => {
    const { state, watched, written } = large();
    const evaluated: string[] = [];
    const ids = ['n0', 'n5', 'n6', 'n7', 'n8'];
    const geometries = ids.map((id) =>
      computed(() => {
        evaluated.push(id);
        return state.geometry(id);
      }),
    );
    const read = () => geometries.map((geometry) => geometry());
    read();
    expect(watched.take().sort()).toEqual(ids);
    evaluated.length = 0;

    state.updateNode('n0', { position: { x: 7, y: 7 } });
    // The write looks at the node it changes; the write-back copies references only.
    expect(watched.take()).toEqual(['n0']);
    expect(written).toHaveLength(1);
    expect(read()[2]?.positionAbsolute).toEqual({ x: 7 + 750 + 900, y: 7 });
    expect(evaluated).toEqual(['n0', 'n5', 'n6']);
    expect(watched.take().sort()).toEqual(['n5', 'n6']);
  });

  it('never evaluates a geometry nobody reads', () => {
    const { state, watched } = large();
    state.geometry('n3');
    state.updateNode('n3', { position: { x: 1, y: 1 } });
    state.takeChangedIds();
    watched.take();
    state.updateNode('n4', { position: { x: 1, y: 1 } });
    expect(state.geometry('n3')?.positionAbsolute).toEqual({ x: 1, y: 1 });
    expect(watched.take()).toEqual(['n4']);
    expect(state.takeChangedIds()).toEqual(['n4']);
  });

  it('selects and hides one node without a look at the others', () => {
    const { state, transactions, watched } = large();
    expect(state.selectedIds()).toEqual([]);
    transactions.commit({ nodeChanges: [{ id: 'n9', type: 'select', selected: true }] });
    state.updateNode('n8', { hidden: true });
    expect(state.selectedIds()).toEqual(['n9']);
    expect(state.hiddenIds()).toEqual(['n8']);
    expect(watched.take().sort()).toEqual(['n8', 'n9']);
    transactions.commit({ nodeChanges: [{ id: 'n9', type: 'select', selected: false }] });
    expect(state.selectedIds()).toEqual([]);
    expect(watched.take()).toEqual([]);
  });

  it('notifies the readers of what changed', () => {
    const { state, transactions } = createNodes(gridNodes(3));
    const runs: string[] = [];
    const signals = {
      ids: computed(() => (runs.push('ids'), state.ids())),
      n0: computed(() => (runs.push('n0'), state.node('n0'))),
      n1: computed(() => (runs.push('n1'), state.node('n1'))),
      gone: computed(() => (runs.push('gone'), state.node('new'))),
    };
    const read = (): string[] => {
      runs.length = 0;
      for (const value of Object.values(signals)) value();
      return [...runs];
    };
    read();
    const { ids } = state;
    const before = ids();
    state.updateNode('n0', { position: { x: 9, y: 9 } });
    expect(read()).toEqual(['n0']);
    expect(ids()).toBe(before);
    state.addNodes(testNode('new', 0, 0));
    expect(read()).toEqual(['ids', 'gone']);
    expect(signals.gone()).toMatchObject({ id: 'new' });
    transactions.commit({ nodeOrder: ['new', 'n1', 'n0', 'n2'] });
    expect(read()).toEqual(['ids']);
    expect(ids()).toEqual(['new', 'n1', 'n0', 'n2']);
    transactions.commit({ nodeChanges: [{ id: 'n1', type: 'remove' }] });
    expect(read()).toEqual(['ids', 'n1']);
    expect(signals.n1()).toBeUndefined();
  });

  it('gives a new list only when something changed, and the same objects in it', () => {
    const { state } = createNodes(gridNodes(3));
    const before = state.list();
    expect(state.list()).toBe(before);
    state.updateNode('n1', { type: 'other' });
    const after = state.list();
    expect(after).not.toBe(before);
    expect(after.map((node, index) => node === before[index])).toEqual([true, false, true]);
    expect(before[1]?.type).toBeUndefined();
  });

  it('counts what changes geometry, and names the nodes with everything below them once', () => {
    const { state } = createNodes(nestedNodes());
    state.takeChangedIds();
    const epoch = state.geometryEpoch();
    state.updateNodeData('group', { label: 'new' });
    expect(state.geometryEpoch()).toBe(epoch);
    expect(state.takeChangedIds()).toEqual([]);
    state.updateNode('group', { position: { x: 0, y: 0 } });
    expect(state.geometryEpoch()).toBeGreaterThan(epoch);
    expect([...state.takeChangedIds()].sort()).toEqual(['a', 'a1', 'b', 'group']);
    expect(state.takeChangedIds()).toEqual([]);
  });

  it('names every node when an option moves all of them', () => {
    const nodeOrigin = signal<NodeOrigin>([0, 0]);
    const { state } = createNodes(gridNodes(3), { nodeOrigin });
    state.takeChangedIds();
    const epoch = state.geometryEpoch();
    nodeOrigin.set([0.5, 0.5]);
    expect(state.geometryEpoch()).toBeGreaterThan(epoch);
    expect(state.takeChangedIds()).toHaveLength(3);
  });
});

describe('geometry (US-101-02)', () => {
  it('is what the kernel computes, with every option', () => {
    const nodeOrigin = signal<NodeOrigin>([0, 0]);
    const nodeExtent = signal<CoordinateExtent>(infiniteExtent);
    const elevateNodesOnSelect = signal(true);
    const zIndexMode = signal<'basic' | 'auto' | 'manual'>('basic');
    const node = testNode('a', 200, 100, { selected: true, zIndex: 3 });
    const { state } = createNodes([node], { nodeOrigin, nodeExtent, elevateNodesOnSelect, zIndexMode });
    const expected = () =>
      resolveNodeGeometry(node, undefined, {
        nodeOrigin: nodeOrigin(),
        nodeExtent: nodeExtent(),
        elevateNodesOnSelect: elevateNodesOnSelect(),
        zIndexMode: zIndexMode(),
        rootParentIndex: undefined,
        isParent: false,
      });
    const check = () => {
      expect(state.geometry('a')).toEqual(expected());
      return state.geometry('a');
    };
    expect(check()?.z).toBe(1003);
    nodeOrigin.set([0.5, 0.5]);
    expect(check()?.positionAbsolute).toEqual({ x: 150, y: 80 });
    nodeExtent.set([
      [0, 0],
      [120, 90],
    ]);
    expect(check()?.positionAbsolute.x).toBeLessThan(150);
    elevateNodesOnSelect.set(false);
    expect(check()?.z).toBe(3);
    elevateNodesOnSelect.set(true);
    zIndexMode.set('manual');
    expect(check()?.z).toBe(3);
  });

  it('keeps its object while nothing in it changes', () => {
    const { state } = createNodes(gridNodes(2));
    const geometry = state.geometry('n1');
    state.updateNodeData('n1', { label: 'new' });
    expect(state.geometry('n1')).toBe(geometry);
  });

  it('steps root parents apart in the mode auto', () => {
    const { state } = createNodes(
      [
        testNode('g1', 0, 0),
        testNode('c1', 0, 0, { parentId: 'g1' }),
        testNode('g2', 0, 0),
        testNode('c2', 0, 0, { parentId: 'g2' }),
      ],
      { zIndexMode: () => 'auto' },
    );
    const z = (id: string): number => state.geometry(id)?.z ?? -1;
    expect(z('g2')).toBeGreaterThan(z('g1'));
    expect(z('c1')).toBeGreaterThan(z('g1'));
    const before = z('g1');
    state.changeParent('c2', null);
    expect(z('g1')).toBe(before);
    expect(z('g2')).toBe(0);
  });

  it('assembles the view of upstream, and nobody can change the node through it', () => {
    const { state, array } = createNodes([testNode('a', 5, 6)]);
    state.setMeasurements([{ id: 'a', dimensions: { width: 70, height: 30 } }]);
    const view = state.internalNode('a');
    expect(view).toMatchObject({
      id: 'a',
      measured: { width: 70, height: 30 },
      internals: { positionAbsolute: { x: 5, y: 6 }, z: 0, handleBounds: { source: [{ x: 49 }], target: [{ x: 49 }] } },
    });
    expect(state.internalNode('a')).toBe(view);
    expect(view?.internals.userNode).toBe(array()?.[0]);
    expect(array()?.[0]).not.toHaveProperty('internals');
  });

  it('gives functions of the kernel a map of the nodes', () => {
    const { state } = createNodes(nestedNodes());
    const lookup = state.lookup();
    expect(lookup.size).toBe(5);
    expect(lookup.has('a1')).toBe(true);
    expect(lookup.has('x')).toBe(false);
    expect([...lookup.keys()]).toEqual(state.ids());
    expect([...lookup.values()].map(({ id }) => id)).toEqual(state.ids());
    expect([...lookup].map(([id]) => id)).toEqual(state.ids());
    const seen: string[] = [];
    lookup.forEach((node, id, map) => {
      expect(map.get(id)).toBe(node);
      seen.push(id);
    });
    expect(seen).toEqual(state.ids());
  });
});

describe('sub-flows (US-101-03)', () => {
  it('do not depend on the order of the array, which decides the order of rendering', () => {
    const nodes = nestedNodes();
    const places = (list: readonly Node[]) => {
      const { state } = createNodes(list);
      expect(state.ids()).toEqual(list.map(({ id }) => id));
      return Object.fromEntries(nodes.map(({ id }) => [id, state.geometry(id)]));
    };
    expect(places([...nodes].reverse())).toEqual(places(nodes));
  });

  it('keep a child with the extent "parent" inside', () => {
    const { state } = createNodes(nestedNodes());
    state.updateNode('b', { position: { x: 5000, y: -50 } });
    expect(state.geometry('b')?.positionAbsolute).toEqual({ x: 100 + 400 - 100, y: 100 });
  });

  it('report a missing parent once and show the other nodes', () => {
    const { state, reported } = createNodes([testNode('a', 1, 2, { parentId: 'gone' }), testNode('b', 3, 4)]);
    expect(codes(reported)).toEqual(['104']);
    expect(state.geometry('a')?.positionAbsolute).toEqual({ x: 1, y: 2 });
    expect(state.geometry('b')?.positionAbsolute).toEqual({ x: 3, y: 4 });
    state.updateNode('a', { position: { x: 5, y: 5 } });
    expect(reported).toHaveLength(1);

    state.addNodes(testNode('gone', 100, 100));
    expect(state.geometry('a')?.positionAbsolute).toEqual({ x: 105, y: 105 });
    expect(state.children('gone')).toEqual(['a']);
  });

  it('report the children of a parent that was removed', () => {
    const { state, reported, array } = createNodes(nestedNodes());
    expect(reported).toEqual([]);
    array.update((nodes) => nodes?.filter(({ id }) => id !== 'a'));
    expect(state.geometry('a1')?.positionAbsolute).toEqual({ x: 10, y: 10 });
    expect(codes(reported)).toEqual(['104']);
  });

  it('report the extent "parent" without a parent as error 005', () => {
    const { state, reported } = createNodes([testNode('a', 0, 0, { extent: 'parent' })]);
    expect(codes(reported)).toEqual(['005']);
    expect(state.geometry('a')?.positionAbsolute).toEqual({ x: 0, y: 0 });
  });

  it('report a cycle and show its nodes, until it is gone', () => {
    const { state, reported } = createNodes([
      testNode('a', 1, 0, { parentId: 'b' }),
      testNode('b', 2, 0, { parentId: 'a' }),
      testNode('c', 4, 0, { parentId: 'b' }),
      testNode('self', 8, 0, { parentId: 'self' }),
    ]);
    expect(codes(reported)).toEqual(['103', '103']);
    const x = () => ['a', 'b', 'c', 'self'].map((id) => state.geometry(id)?.positionAbsolute.x);
    expect(x()).toEqual([1, 2, 6, 8]);
    expect(state.takeChangedIds()).toHaveLength(4);
    state.changeParent('b', null);
    expect(x()).toEqual([3, 2, 6, 8]);
  });
});

describe('changeParent (US-101-03)', () => {
  it('keeps the node where it is on the canvas', () => {
    const { state, committed, reported } = createNodes(nestedNodes());
    const place = state.geometry('a1')?.positionAbsolute;
    state.changeParent('a1', 'b');
    expect(state.node('a1')).toMatchObject({ parentId: 'b' });
    expect([state.children('a'), state.children('b')]).toEqual([[], ['a1']]);
    expect(state.geometry('a1')?.positionAbsolute).toEqual(place);
    state.changeParent('a1', null);
    expect(state.node('a1')?.parentId).toBeUndefined();
    expect(state.node('a1')?.position).toEqual(place);
    expect(committed).toHaveLength(2);
    expect(reported).toEqual([]);
  });

  it('does nothing for a node that is not there, and refuses a parent inside the node', () => {
    const { state, committed, reported } = createNodes(nestedNodes());
    state.changeParent('gone', 'a');
    state.changeParent('a', 'gone');
    state.changeParent('a', 'a');
    state.changeParent('group', 'a1');
    state.changeParent('a', 'group');
    expect(committed).toEqual([]);
    expect(codes(reported)).toEqual(['012', '104', '103']);
  });
});

describe('indexes (US-101-12)', () => {
  it('change the children of a node only when one comes, goes or moves elsewhere', () => {
    const { state } = createNodes(nestedNodes());
    const children = state.children('group');
    state.updateNode('a', { position: { x: 1, y: 1 }, selected: true });
    expect(state.children('group')).toBe(children);
    state.addNodes(testNode('c', 0, 0, { parentId: 'group' }));
    expect(state.children('group')).toEqual(['a', 'b', 'c']);
    state.updateNode('b', { parentId: 'a' });
    expect(state.children('group')).toEqual(['a', 'c']);
    expect(state.children('a')).toEqual(['a1', 'b']);
  });

  it('report an id that is there twice; the last node wins, in the place of the first', () => {
    const { state, reported, array } = createNodes([testNode('a', 1, 1), testNode('z', 0, 0), testNode('a', 2, 2)]);
    expect(codes(reported)).toEqual(['101']);
    expect(state.ids()).toEqual(['a', 'z']);
    const a = state.node('a');
    expect(a?.position).toEqual({ x: 2, y: 2 });
    // The object that is in the state already is the last one, and then it is not.
    if (a) array.set([testNode('a', 7, 7), a]);
    expect(state.node('a')).toBe(a);
    if (a) array.set([a, testNode('a', 8, 8)]);
    expect(state.node('a')?.position).toEqual({ x: 8, y: 8 });
  });

  it('report an id that is added again and keep the node that is there', () => {
    const { state, reported } = createNodes([testNode('a', 1, 1)]);
    state.addNodes([testNode('a', 3, 3), testNode('b', 0, 0), testNode('b', 1, 1)]);
    expect(state.node('a')?.position).toEqual({ x: 1, y: 1 });
    expect(state.node('b')?.position).toEqual({ x: 0, y: 0 });
    expect(codes(reported)).toEqual(['101', '101']);
    state.setNodes([testNode('c', 3, 3), testNode('b', 0, 0), testNode('c', 4, 4)]);
    expect(state.list()).toMatchObject([{ id: 'c', position: { x: 4, y: 4 } }, { id: 'b' }]);
    expect(codes(reported)).toEqual(['101', '101', '101']);
  });
});

describe('writes through the instance (US-101-06, US-101-08, US-100-03)', () => {
  it('can be read on the next line', () => {
    const { state } = createNodes(gridNodes(2));
    state.setNodes([testNode('x', 1, 2)]);
    expect(state.internalNode('x')?.internals.positionAbsolute).toEqual({ x: 1, y: 2 });
    expect(state.ids()).toEqual(['x']);
    state.updateNode('x', { position: { x: 3, y: 4 } });
    expect(state.node('x')?.position).toEqual({ x: 3, y: 4 });
    expect(state.geometry('x')?.positionAbsolute).toEqual({ x: 3, y: 4 });
  });

  it('takes an array or a function, and one node or a list', () => {
    const { state } = createNodes(gridNodes(2));
    state.setNodes((nodes) => nodes.slice(1));
    state.addNodes(testNode('a', 0, 0));
    state.addNodes([testNode('b', 0, 0), testNode('c', 0, 0)]);
    expect(state.ids()).toEqual(['n1', 'a', 'b', 'c']);
  });

  it('emits the smallest changes, each write as one transaction with the origin api', () => {
    const { state, committed, emitted } = createNodes(gridNodes(4));
    const [n0, n1, , n3] = state.list();
    if (!n0 || !n1 || !n3) throw new Error('no nodes');
    const { height, ...n1WithoutHeight } = n1;
    expect(height).toBeDefined();
    state.setNodes([{ ...n0 }, testNode('new', 0, 0), { ...n1WithoutHeight, type: 'task' }, n3]);
    expect(emitted).toEqual([
      [
        { id: 'new', type: 'add', item: testNode('new', 0, 0), index: 1 },
        { id: 'n2', type: 'remove' },
        { id: 'n1', type: 'update', item: { type: 'task' }, unset: ['height'] },
      ],
    ]);
    expect(committed).toHaveLength(1);
    expect(committed[0]?.meta.origin).toBe('api');
    expect(committed[0]?.inverse.nodeChanges).toHaveLength(3);
    expect(state.ids()).toEqual(['n0', 'new', 'n1', 'n3']);
    expect(state.node('n1')).not.toHaveProperty('height');

    state.setNodes((nodes) => nodes);
    state.setNodes((nodes) => nodes.map((node) => ({ ...node, position: { ...node.position } })));
    expect(committed).toHaveLength(1);
    state.setNodes((nodes) => [...nodes].reverse());
    expect(committed[1]).toMatchObject({ nodeChanges: [], nodeOrder: ['n3', 'n1', 'new', 'n0'] });
    expect(state.ids()).toEqual(['n3', 'n1', 'new', 'n0']);
  });

  it('merges an update and replaces with { replace: true }', () => {
    const { state, committed } = createNodes([testNode('a', 0, 0, { type: 'task' })]);
    state.updateNode('a', { selected: true });
    state.updateNode('a', (node) => ({ position: { x: node.position.x + 1, y: 0 } }));
    expect(state.node('a')).toMatchObject({ type: 'task', selected: true, position: { x: 1, y: 0 } });
    state.updateNode('a', { id: 'a', position: { x: 9, y: 9 }, data: {} }, { replace: true });
    expect(state.node('a')).toEqual({ id: 'a', position: { x: 9, y: 9 }, data: {} });
    // Upstream merges what is not a whole node.
    state.updateNode('a', { type: 'half' }, { replace: true });
    expect(state.node('a')).toMatchObject({ type: 'half', position: { x: 9, y: 9 } });
    const { length } = committed;
    state.updateNode('a', { type: 'half' });
    state.updateNode('gone', { type: 'x' });
    expect(committed).toHaveLength(length);
  });

  it('merges data and replaces it with { replace: true }', () => {
    const { state, committed, emitted } = createNodes([testNode('a', 0, 0)]);
    state.updateNodeData('a', { done: true, label: 'a' });
    expect(emitted).toEqual([[{ id: 'a', type: 'data', data: { done: true } }]]);
    state.updateNodeData('a', ({ data }) => ({ done: !data['done'] }));
    expect(state.node('a')?.data).toEqual({ label: 'a', done: false });
    state.updateNodeData('a', { only: 1 }, { replace: true });
    expect(state.node('a')?.data).toEqual({ only: 1 });
    const { length } = committed;
    state.updateNodeData('a', { only: 1 });
    state.updateNodeData('gone', { only: 1 });
    expect(committed).toHaveLength(length);
  });

  it('lets a replacement change the id', () => {
    const { state } = createNodes(gridNodes(3));
    state.updateNode('n1', testNode('renamed', 0, 0), { replace: true });
    expect(state.ids()).toEqual(['n0', 'renamed', 'n2']);
    expect(state.node('n1')).toBeUndefined();
    const nodes = state.list();
    state.setNodes(nodes.map((node) => (node.id === 'n0' ? { ...node, id: 'first' } : node)));
    expect(state.ids()).toEqual(['first', 'renamed', 'n2']);
    state.updateNode('n2', { id: 'last' });
    expect(state.ids()).toEqual(['first', 'renamed', 'last']);
  });

  it('returns the bounds of nodes, internal nodes and ids, also for another origin', () => {
    const nodeOrigin = signal<NodeOrigin>([0, 0]);
    const { state } = createNodes(nestedNodes(), { nodeOrigin });
    const [group, a] = [state.node('group'), state.internalNode('a')];
    if (!group || !a) throw new Error('no nodes');
    expect(state.getNodesBounds(['a', 'b'])).toEqual({ x: 120, y: 120, width: 330, height: 200 });
    expect(state.getNodesBounds([group, a, 'free'])).toEqual({ x: 100, y: 0, width: 600, height: 400 });
    expect(state.getNodesBounds([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    nodeOrigin.set([0.5, 0.5]);
    expect(state.getNodesBounds(['free'])).toEqual({ x: 550, y: -20, width: 100, height: 40 });
  });

  it('forbids a write in a computed', () => {
    const { state } = createNodes(gridNodes(1));
    const bad = computed(() => {
      state.updateNode('n0', { type: 'x' });
      return 1;
    });
    expect(() => bad()).toThrow();
    expect(state.node('n0')?.type).toBeUndefined();
  });
});

describe('drafts (US-100-04)', () => {
  it('show every write inside transact, and write back once', () => {
    const { state, transactions, written, committed } = createNodes(nestedNodes());
    transactions.transact(() => {
      state.addNodes(testNode('c', 0, 0, { parentId: 'group', selected: true }));
      state.updateNode('c', { position: { x: 1, y: 1 }, hidden: true });
      state.changeParent('a1', 'c');
      expect(state.children('group')).toEqual(['a', 'b', 'c']);
      expect([state.selectedIds(), state.hiddenIds()]).toEqual([['c'], ['c']]);
      expect(state.geometry('c')?.positionAbsolute).toEqual({ x: 101, y: 101 });
      expect(written).toEqual([]);
    });
    expect([written.length, committed.length]).toEqual([1, 1]);
    expect(state.node('c')).toMatchObject({ position: { x: 1, y: 1 }, hidden: true });
    expect(state.children('c')).toEqual(['a1']);
  });

  it('leave nothing behind when the function throws', () => {
    const { state, transactions, written, reported } = createNodes(nestedNodes());
    state.setMeasurements([{ id: 'a', dimensions: { width: 7, height: 7 } }]);
    const look = () => ({
      list: state.list(),
      ids: state.ids(),
      children: [state.children('group'), state.children('a')],
      selected: state.selectedIds(),
      hidden: state.hiddenIds(),
      measured: state.measured('a'),
      size: state.geometry('a')?.dimensions,
      ready: state.nodesInitialized(),
    });
    const before = look();
    expect(() => {
      transactions.transact(() => {
        state.setNodes([testNode('x', 0, 0, { parentId: 'nobody', extent: 'parent', selected: true })]);
        expect(state.node('a')).toBeUndefined();
        state.addNodes([testNode('a', 0, 0, { hidden: true }), testNode('new', 0, 0, { parentId: 'group' })]);
        expect(state.measured('a')).toEqual({ width: 7, height: 7 });
        throw new Error('stop');
      });
    }).toThrow('stop');
    expect(look()).toEqual(before);
    expect(state.list()).toBe(before.list);
    expect(written).toEqual([]);
    expect(reported).toEqual([]);
  });

  it('end once', () => {
    const { state } = createNodes(gridNodes(1));
    const end = state.draft();
    state.apply([{ id: 'n0', type: 'select', selected: true }]);
    end();
    state.updateNode('n0', { type: 'x' });
    end();
    expect(state.node('n0')).toMatchObject({ type: 'x' });
    expect(state.selectedIds()).toEqual([]);
  });

  it('are invisible to an effect', () => {
    const { state, transactions } = createNodes(gridNodes(2));
    const seen: (string | undefined)[] = [];
    TestBed.runInInjectionContext(() =>
      effect(() => {
        seen.push(state.node('n0')?.type);
      }),
    );
    TestBed.tick();
    transactions.transact(() => {
      state.updateNode('n0', { type: 'one' });
      state.updateNode('n0', { type: 'two' });
    });
    TestBed.tick();
    expect(seen).toEqual([undefined, 'two']);
  });
});
