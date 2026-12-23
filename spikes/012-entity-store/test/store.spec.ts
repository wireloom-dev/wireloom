import { computed } from '@angular/core';
import { ArraySignalStore, VersionSignalStore } from '../store/alternatives';
import { graph } from '../store/graph';
import type { EntityStore, Node } from '../store/model';
import { SignalPerEntityStore } from '../store/signal-per-entity';
import { Transactions, type NodeChange, type NodeChangeset } from '../store/transactions';
import { Views } from '../store/views';

const at = (x: number, y = 0): { x: number; y: number } => ({ x, y });
const plain = (id: string, x = 0, extra: Partial<Node> = {}): Node => ({ id, position: at(x), ...extra });

function load<S extends EntityStore>(store: S, size: number): S {
  const { nodes, edges } = graph(size);
  store.setNodes(nodes);
  store.setEdges(edges);
  return store;
}

function render(store: EntityStore): Views {
  const views = new Views(true);
  for (const id of store.nodeIds()) views.node(store, id);
  for (const id of store.edgeIds()) views.edge(store, id);
  views.ran.length = 0;
  store.counters.geometry = 0;
  store.counters.endpoints = 0;
  return views;
}

describe('one dragged node among 10k', () => {
  it('(a) runs one node view, its two edge views and no computed of an unrelated node', () => {
    const store = load(new SignalPerEntityStore(), 10_000);
    const views = render(store);
    store.move([['n5000', at(1, 2)]]);
    views.flush();
    expect(views.ran.sort()).toEqual(['edge:e5000', 'edge:e5001', 'node:n5000']);
    expect(store.counters).toEqual({ geometry: 1, endpoints: 2 });
  });

  it('(b) runs the same views but evaluates something for every rendered entity', () => {
    const store = load(new ArraySignalStore(), 10_000);
    const views = render(store);
    let evaluated = 0;
    const probe = computed(() => {
      evaluated++;
      return store.node('n1');
    });
    probe();
    store.move([['n5000', at(1, 2)]]);
    views.flush();
    probe();
    expect(views.ran.sort()).toEqual(['edge:e5000', 'edge:e5001', 'node:n5000']);
    // Geometry stops at the equal node object, but every per-id lookup `computed` ran again.
    expect(store.counters.geometry).toBe(1);
    expect(evaluated).toBe(1);
  });

  it('(c) runs the same views, computing eagerly', () => {
    const store = load(new VersionSignalStore(), 10_000);
    const views = render(store);
    store.move([['n5000', at(1, 2)]]);
    views.flush();
    expect(views.ran.sort()).toEqual(['edge:e5000', 'edge:e5001', 'node:n5000']);
    expect(store.counters).toEqual({ geometry: 1, endpoints: 2 });
  });
});

describe('laziness', () => {
  it('(a) computes nothing for children that nobody renders or queries when their parent moves', () => {
    const store = load(new SignalPerEntityStore(), 10_000);
    expect(store.statistics().geometries).toBe(0);
    const views = new Views();
    views.node(store, 'n0');
    store.counters.geometry = 0;
    store.move([['n0', at(50)]]);
    views.flush();
    expect(store.counters.geometry).toBe(1);
    expect(store.statistics().geometries).toBe(1);
    // Queried later, a child is right.
    expect(store.geometry('n1')?.x).toBe(50 + 200);
    expect(store.counters.geometry).toBe(2);
  });

  it('(c) cannot: the write path computes the whole subtree', () => {
    const store = load(new VersionSignalStore(), 10_000);
    store.counters.geometry = 0;
    store.move([['n0', at(50)]]);
    expect(store.counters.geometry).toBe(1001);
  });
});

describe('slots follow nodes that come and go', () => {
  it('resolves a parent and edge ends that arrive after the child and the edge', () => {
    const store = new SignalPerEntityStore();
    store.setEdges([{ id: 'e', source: 'child', target: 'other' }]);
    const x = computed(() => store.geometry('child')?.x);
    const ends = computed(() => store.endpoints('e')?.sx);
    expect([x(), ends()]).toEqual([undefined, undefined]);
    store.setNodes([plain('child', 10, { parentId: 'parent' }), plain('other')]);
    expect([x(), ends()]).toEqual([10, 85]);
    store.setNodes([plain('parent', 100), plain('child', 10, { parentId: 'parent' }), plain('other')]);
    expect([x(), ends()]).toEqual([110, 185]);
    store.setNodes([plain('parent', 100)]);
    expect([x(), ends()]).toEqual([undefined, undefined]);
    store.clear();
    expect(store.statistics().slots).toBe(0);
  });
});

describe('indexes follow writes without an effect per entity', () => {
  it('keeps connections, children, selection and the dirty set', () => {
    const store = load(new SignalPerEntityStore(), 5);
    const { indexes } = store;
    const connections = computed(() => indexes.connections('n2'));
    expect(connections()).toEqual(['e2', 'e3']);
    store.writeEdge({ id: 'e2', source: 'n4', target: 'n3' });
    expect(connections()).toEqual(['e3']);
    expect(indexes.children('n0')).toEqual(['n1', 'n2', 'n3', 'n4']);

    store.writeNode('n3', { id: 'n3', position: at(0), selected: true });
    store.writeEdge({ id: 'e1', source: 'n0', target: 'n1', selected: true });
    expect([indexes.selectedNodeIds(), indexes.selectedEdgeIds()]).toEqual([['n3'], ['e1']]);
    expect(indexes.children('n0')).toEqual(['n1', 'n2', 'n4']);

    indexes.drainDirty();
    const epoch = indexes.spatialEpoch();
    store.counters.geometry = 0;
    store.move([['n0', at(5)]]);
    store.move([['n0', at(6)]]);
    expect(indexes.spatialEpoch()).toBe(epoch + 1);
    expect(indexes.drainDirty()).toEqual(['n0', 'n1', 'n2', 'n4']);
    expect(store.counters.geometry).toBe(0);
  });
});

describe('the transaction path', () => {
  const setup = (hooks: ConstructorParameters<typeof Transactions>[1] = {}) => {
    const store = new SignalPerEntityStore();
    store.setNodes([plain('a', 1), plain('b', 2)]);
    return { store, transactions: new Transactions(store, hooks) };
  };

  it('asks guards, then interceptors, then subscribers, and applies synchronously', () => {
    const order: string[] = [];
    const { store, transactions } = setup({
      guards: [(changes) => (order.push('guard'), changes.length > 0)],
      interceptors: [
        (changes, next) => (order.push('first'), next(changes)),
        (changes, next) => (order.push('second'), next(changes.filter((c) => c.type !== 'remove'))),
      ],
      emit: (changeset: NodeChangeset) => {
        order.push('emit');
        changeset.changes = changeset.changes.filter((c) => c.type !== 'select');
      },
    });
    transactions.commit(
      [
        { type: 'position', id: 'a', position: at(9) },
        { type: 'select', id: 'a', selected: true },
        { type: 'remove', id: 'b' },
      ],
      { origin: 'api' },
    );
    expect(order).toEqual(['guard', 'first', 'second', 'emit']);
    // The removal was taken out by an interceptor, the selection by the subscriber.
    expect(store.snapshot()).toEqual([plain('a', 9), plain('b', 2)]);
    expect(transactions.commit([], { origin: 'api' })).toBeUndefined();
  });

  it('computes an inverse that restores every change type, order included', () => {
    const { store, transactions } = setup();
    const before = store.snapshot();
    const changes: NodeChange[] = [
      { type: 'position', id: 'a', position: at(9) },
      { type: 'select', id: 'a', selected: true },
      { type: 'replace', id: 'a', item: plain('a', 7) },
      { type: 'remove', id: 'a' },
      { type: 'add', item: plain('c'), index: 0 },
    ];
    const committed = transactions.commit(changes, { origin: 'api' });
    expect(store.nodeIds()).toEqual(['c', 'b']);
    transactions.commit(committed?.inverse ?? [], { origin: 'history' });
    expect(store.nodeIds()).toEqual(['a', 'b']);
    expect(store.snapshot().map((n) => [n.position.x, !!n.selected])).toEqual(
      before.map((n) => [n.position.x, !!n.selected]),
    );
  });

  it('gives a live transaction one inverse, from before its first frame', () => {
    const { transactions } = setup();
    const live = transactions.live('user');
    for (const x of [10, 20, 30]) live.update([{ type: 'position', id: 'a', position: at(x), dragging: true }]);
    expect(live.end().inverse).toEqual([{ type: 'position', id: 'a', position: at(1) }]);
  });

  it('emits and does not apply in controlled mode', () => {
    const emit = vi.fn();
    const { store, transactions } = setup({ emit, controlled: () => true });
    transactions.commit([{ type: 'remove', id: 'a' }], { origin: 'user' });
    expect(emit).toHaveBeenCalledOnce();
    expect(store.nodeIds()).toEqual(['a', 'b']);
  });
});
