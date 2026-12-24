import { Component, computed, effect, inject, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CommittedTransaction, EdgeChange, Node, NodeChange, Transaction } from '@wireloom/kernel';
import { provideWireloom, withChangeInterceptors } from '../../config';
import { EdgesState, FlowEvents, FlowOptions, FlowTransactions, NodesState } from '../../contracts';
import {
  FakeEdgesState,
  FakeNodesState,
  chainEdges,
  createFlowInjector,
  gridNodes,
  testNode,
} from '../../testing-internal';
import { FLOW_ID } from '../../tokens';
import type { ChangeInterceptor, FlowOptionSource } from '../../types';
import { injectChangeInterceptor } from './index';

/** A flow of three connected nodes on fake entity states, with everything the hub says. */
function setup(options: FlowOptionSource = {}, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers });
  const injector = createFlowInjector(
    { provide: NodesState, useClass: FakeNodesState },
    { provide: EdgesState, useClass: FakeEdgesState },
    { provide: FLOW_ID, useValue: signal('of the flow') },
  );
  injector.get(FlowOptions).connect(options);
  const nodes = injector.get(NodesState);
  const edges = injector.get(EdgesState);
  nodes.setNodes(gridNodes(3));
  edges.setEdges(chainEdges(gridNodes(3)));
  const events = injector.get(FlowEvents);
  const heard: string[] = [];
  const committed: CommittedTransaction[] = [];
  const frames: Transaction[] = [];
  const nodeChanges: NodeChange[][] = [];
  events.on('nodeChanges', (changes) => {
    heard.push('nodeChanges');
    nodeChanges.push(changes.toArray());
  });
  events.on('edgeChanges', () => heard.push('edgeChanges'));
  events.on('transaction', (transaction) => {
    heard.push('transaction');
    committed.push(transaction);
  });
  events.on('transactionFrame', (transaction) => {
    heard.push('transactionFrame');
    frames.push(transaction);
  });
  const transactions = injector.get(FlowTransactions);
  const graph = () => [nodes.list(), edges.list()];
  const x = (id: string) => nodes.node(id)?.position.x;
  return { transactions, nodes, edges, events, heard, committed, frames, nodeChanges, graph, x };
}

const move = (id: string, x: number, dragging = true): NodeChange => ({
  id,
  type: 'position',
  position: { x, y: 0 },
  dragging,
});
const remove = (id: string): NodeChange & EdgeChange => ({ id, type: 'remove' });
const select = (id: string): NodeChange & EdgeChange => ({ id, type: 'select', selected: true });
const add = (item: Node): NodeChange => ({ id: item.id, type: 'add', item });

describe('a write', () => {
  it('is readable on the next line, with its inverse in the committed transaction', () => {
    const { transactions, nodes, committed, heard, graph } = setup();
    const before = graph();
    const position = computed(() => nodes.node('n0')?.position.x);
    expect(position()).toBe(0);
    const done = transactions.commit({ nodeChanges: [move('n0', 7)] }, { label: 'Nudge', gesture: 'g1' });
    expect(position()).toBe(7);
    expect(done).toBe(committed[0]);
    expect(done?.meta).toEqual({ origin: 'api', label: 'Nudge', gesture: 'g1' });
    expect(heard).toEqual(['nodeChanges', 'transaction']);
    transactions.commit(done?.inverse ?? {}, { origin: 'history' });
    expect(graph()).toEqual(before);
    expect(committed[1]?.meta).toEqual({ origin: 'history' });
  });

  it('goes through interceptors, outputs, state and channel in this order, whatever its origin', () => {
    const { transactions, nodes, events, heard } = setup();
    const size = (who: string) => `${who} sees ${nodes.ids().length.toString()}`;
    transactions.intercept((changes, next) => {
      heard.push(size('interceptor'));
      next(changes);
    });
    events.on('nodeChanges', () => heard.push(size('handler')));
    events.on('transaction', () => heard.push(size('subscriber')));
    let count = 3;
    for (const origin of ['user', 'api', 'remote', 'history', 'agent'] as const) {
      heard.length = 0;
      transactions.commit(
        {
          nodeChanges: [add(testNode(origin, 0, 0))],
          edgeChanges: [{ id: 'e0', type: 'data', data: { origin } }],
        },
        { origin },
      );
      expect(heard).toEqual([
        `interceptor sees ${count.toString()}`,
        'nodeChanges',
        `handler sees ${count.toString()}`,
        'edgeChanges',
        'transaction',
        `subscriber sees ${(count + 1).toString()}`,
      ]);
      count += 1;
    }
  });

  it('is one of its own each time', () => {
    const { transactions, nodeChanges, committed } = setup();
    for (let i = 1; i <= 10; i += 1) transactions.commit({ nodeChanges: [move('n0', i)] });
    expect(nodeChanges).toHaveLength(10);
    expect(committed).toHaveLength(10);
  });

  it('restores removed elements at their place, and the order', () => {
    const { transactions, nodes, edges, graph } = setup();
    const before = graph();
    const removed = transactions.commit({ nodeChanges: [remove('n1')], edgeChanges: [remove('e0')] });
    expect([nodes.ids(), edges.ids()]).toEqual([['n0', 'n2'], ['e1']]);
    transactions.commit(removed?.inverse ?? {});
    expect(graph()).toEqual(before);
    const ordered = transactions.commit({ nodeOrder: ['n2', 'n0', 'n1'], edgeOrder: ['e1', 'e0'] });
    expect([nodes.ids(), edges.ids()]).toEqual([
      ['n2', 'n0', 'n1'],
      ['e1', 'e0'],
    ]);
    transactions.commit(ordered?.inverse ?? {});
    expect(graph()).toEqual(before);
  });

  it('ends without an event of its own when nothing would change', () => {
    const { transactions, nodes, committed, heard } = setup();
    const before = nodes.list();
    expect(transactions.commit({})).toBeUndefined();
    expect(heard).toEqual([]);
    const nothing: NodeChange[] = [
      move('gone', 1),
      remove('gone'),
      add(testNode('n0', 9, 9)),
      { id: 'n0', type: 'update', item: { height: 40 } },
    ];
    for (const change of nothing) expect(transactions.commit({ nodeChanges: [change] })).toBeUndefined();
    expect(nodes.list()).toBe(before);
    expect(committed).toEqual([]);
  });

  it('survives structuredClone', () => {
    const { transactions } = setup();
    const done = transactions.commit(
      { nodeChanges: [move('n0', 1), remove('n1')], edgeChanges: [select('e0')] },
      { origin: 'agent', label: 'Tidy', gesture: 'none' },
    );
    expect(structuredClone(done)).toStrictEqual(done);
  });

  it('is refused in a computed and in a template', () => {
    const { transactions, heard } = setup();
    const inComputed = computed(() => transactions.commit({ nodeChanges: [move('n0', 1)] }));
    expect(() => inComputed()).toThrow('NG0600');
    @Component({ template: '{{ write() }}' })
    class Writer {
      write(): void {
        transactions.transact(() => undefined);
      }
    }
    expect(() => {
      TestBed.createComponent(Writer).detectChanges();
    }).toThrow('NG0600');
    expect(heard).toEqual([]);
  });

  it('does not make an effect depend on what the write path reads', () => {
    const { transactions, nodes, x } = setup();
    const target = signal(5);
    let runs = 0;
    TestBed.runInInjectionContext(() => {
      effect(() => {
        runs += 1;
        transactions.commit({ nodeChanges: [move('n0', target())] });
      });
    });
    TestBed.tick();
    expect(x('n0')).toBe(5);
    nodes.updateNode('n0', { zIndex: 3 });
    TestBed.tick();
    expect(runs).toBe(1);
    target.set(6);
    TestBed.tick();
    expect(x('n0')).toBe(6);
  });

  it('tells every subscriber of writes in the order they were applied', () => {
    const { transactions, events, committed } = setup();
    const later: (string | undefined)[] = [];
    events.on('transaction', ({ meta }) => {
      if (meta.label === 'first') transactions.commit({ nodeChanges: [select('n1')] }, { label: 'answer' });
    });
    events.on('transaction', ({ meta }) => later.push(meta.label));
    transactions.commit({ nodeChanges: [select('n0')] }, { label: 'first' });
    expect(later).toEqual(['first', 'answer']);
    expect(committed.map(({ meta }) => meta.label)).toEqual(['first', 'answer']);
  });
});

describe('transact', () => {
  it('makes one transaction of several writes, which see each other', () => {
    const { transactions, nodes, heard, committed, graph, x } = setup();
    const before = graph();
    const result = transactions.transact(
      () => {
        expect(transactions.commit({ nodeChanges: [add(testNode('new', 0, 0))] })).toBeUndefined();
        expect(transactions.openMeta()).toEqual({ origin: 'agent', label: 'Grow' });
        const inner = transactions.transact(
          () => {
            transactions.commit({ nodeChanges: [move('new', nodes.ids().length)] });
            return x('new');
          },
          { origin: 'remote', label: 'ignored' },
        );
        transactions.commit({ edgeChanges: [select('e0'), select('e1')], nodeChanges: [select('n1')] });
        expect(heard).toEqual([]);
        return inner;
      },
      { origin: 'agent', label: 'Grow' },
    );
    expect(result).toBe(4);
    expect(heard).toEqual(['nodeChanges', 'edgeChanges', 'transaction']);
    expect(committed[0]?.meta).toEqual({ origin: 'agent', label: 'Grow' });
    expect(nodes.ids()).toEqual(['n0', 'n1', 'n2', 'new']);
    expect(x('new')).toBe(4);
    expect(transactions.openMeta()).toBeUndefined();
    transactions.commit(committed[0]?.inverse ?? {});
    expect(graph()).toEqual(before);
  });

  it('has the origin api without a meta, and emits nothing for nothing', () => {
    const { transactions, committed, heard } = setup();
    transactions.transact(() => undefined);
    transactions.transact(() => transactions.commit({ nodeChanges: [move('gone', 1)] }));
    expect(heard).toEqual([]);
    transactions.transact(() => transactions.commit({ nodeChanges: [select('n0')] }));
    expect(committed[0]?.meta).toEqual({ origin: 'api' });
  });

  it('applies and emits nothing when the function throws', () => {
    const { transactions, nodes, edges, heard } = setup();
    const before = [nodes.list(), edges.list()];
    expect(() => {
      transactions.transact(() => {
        transactions.commit({ nodeChanges: [remove('n0'), move('n1', 9)], edgeChanges: [select('e0')] });
        throw new Error('Changed my mind.');
      });
    }).toThrow('Changed my mind.');
    expect(nodes.list()).toBe(before[0]);
    expect(edges.list()).toBe(before[1]);
    expect(heard).toEqual([]);
    expect(transactions.openMeta()).toBeUndefined();
    transactions.commit({ nodeChanges: [select('n0')] });
    expect(heard).toEqual(['nodeChanges', 'transaction']);
  });

  it('leaves the very same objects when an interceptor drops the whole', () => {
    const { transactions, nodes, heard } = setup();
    transactions.intercept(() => undefined);
    const before = nodes.list();
    transactions.transact(() => transactions.commit({ nodeChanges: [remove('n0')] }));
    expect(nodes.list()).toBe(before);
    expect(heard).toEqual([]);
  });

  it('keeps the order when elements come and go', () => {
    const { transactions, nodes, edges, committed, graph } = setup();
    const before = graph();
    transactions.transact(() => {
      transactions.commit({ nodeChanges: [remove('n0')], edgeChanges: [remove('e0')] });
      transactions.commit({
        nodeChanges: [add(testNode('n0', 5, 5))],
        edgeChanges: [{ id: 'e0', type: 'add', item: { id: 'e0', source: 'n0', target: 'n2' } }],
      });
      expect(nodes.ids()).toEqual(['n1', 'n2', 'n0']);
    });
    expect([nodes.ids(), edges.ids()]).toEqual([
      ['n1', 'n2', 'n0'],
      ['e1', 'e0'],
    ]);
    transactions.commit(committed[0]?.inverse ?? {});
    expect(graph()).toEqual(before);
  });

  it('knows elements the state does not add itself, as in declarative mode', () => {
    const { transactions, nodes, nodeChanges } = setup();
    vi.spyOn(nodes, 'apply').mockImplementation(() => undefined);
    transactions.transact(() => {
      transactions.commit({ nodeChanges: [add(testNode('new', 0, 0))] });
      transactions.commit({ nodeChanges: [move('new', 8), remove('n0')] });
    });
    expect(nodeChanges).toEqual([
      [{ id: 'new', type: 'add', item: { ...testNode('new', 8, 0), dragging: true } }, remove('n0')],
    ]);
  });

  it('leaves a live transaction out of it', () => {
    const { transactions, committed, frames, x } = setup();
    const live = transactions.begin({ gesture: 'node-drag' });
    live.update({ nodeChanges: [move('n0', 50)] });
    transactions.transact(() => {
      transactions.commit({ nodeChanges: [move('n1', 1)] });
      live.update({ nodeChanges: [move('n0', 60)] });
      expect([x('n0'), x('n1')]).toEqual([60, 1]);
      live.rollback();
      expect([x('n0'), x('n1')]).toEqual([0, 1]);
      transactions.commit({ nodeChanges: [select('n1')] });
    });
    expect(committed).toHaveLength(1);
    expect(committed[0]?.nodeChanges.map(({ id }) => id)).toEqual(['n1', 'n1']);
    expect(frames).toHaveLength(3);
    expect([x('n0'), x('n1')]).toEqual([0, 1]);
  });
});

describe('a live transaction', () => {
  it('makes one committed transaction of a drag of 600 frames', () => {
    const { transactions, frames, committed, heard, graph, x } = setup();
    const before = graph();
    const drag = (to: number, dragging = true) => ['n0', 'n1', 'n2'].map((id) => move(id, to, dragging));
    const live = transactions.begin({ label: 'Move nodes', gesture: 'node-drag-1' });
    expect(live.meta).toEqual({ origin: 'user', label: 'Move nodes', gesture: 'node-drag-1', live: true });
    for (let frame = 1; frame <= 600; frame += 1) {
      const step = live.update({ nodeChanges: drag(frame, frame < 600) });
      expect(step?.meta).toEqual(live.meta);
      expect(x('n1')).toBe(frame);
    }
    expect(transactions.isLive('n1')).toBe(true);
    expect(transactions.isLive('e0')).toBe(false);
    expect(committed).toEqual([]);
    expect(frames).toHaveLength(600);
    const done = live.commit();
    expect(transactions.isLive('n1')).toBe(false);
    expect(committed).toEqual([done]);
    expect(done?.meta).toEqual({ origin: 'user', label: 'Move nodes', gesture: 'node-drag-1' });
    expect(done?.nodeChanges).toEqual(drag(600, false));
    expect(structuredClone(done)).toStrictEqual(done);
    expect(heard.filter((name) => name === 'nodeChanges')).toHaveLength(600);
    transactions.commit(done?.inverse ?? {}, { origin: 'history' });
    expect(graph()).toEqual(before);
  });

  it('takes back every step and commits nothing', () => {
    const { transactions, committed, frames, nodeChanges, graph } = setup();
    const before = graph();
    const live = transactions.begin({});
    live.update({ nodeChanges: [move('n0', 5)], edgeChanges: [select('e0')] });
    live.update({ nodeChanges: [remove('n1')] });
    live.rollback();
    expect(graph()).toEqual(before);
    expect(transactions.isLive('n0')).toBe(false);
    expect(committed).toEqual([]);
    expect(frames).toHaveLength(3);
    expect(nodeChanges).toHaveLength(3);
  });

  it('takes back its own fields only, and what is still there', () => {
    const { transactions, nodes, frames } = setup();
    const live = transactions.begin({});
    live.update({ nodeChanges: [move('n0', 5), move('n1', 5)] });
    transactions.commit(
      { nodeChanges: [{ id: 'n0', type: 'data', data: { by: 'a peer' } }, remove('n1')] },
      { origin: 'remote' },
    );
    live.rollback();
    expect(nodes.node('n0')).toMatchObject({ position: { x: 0, y: 0 }, data: { by: 'a peer' } });
    expect(nodes.ids()).toEqual(['n0', 'n2']);
    const alone = transactions.begin({});
    alone.update({ nodeChanges: [move('n2', 5)] });
    transactions.commit({ nodeChanges: [remove('n2')] }, { origin: 'remote' });
    const count = frames.length;
    alone.rollback();
    expect(frames).toHaveLength(count);
  });

  it('may run next to others', () => {
    const { transactions, committed, x } = setup();
    const [first, second] = [transactions.begin({ label: '1' }), transactions.begin({ label: '2' })];
    first.update({ nodeChanges: [move('n0', 5)] });
    second.update({ nodeChanges: [move('n1', 6)] });
    first.commit();
    expect([transactions.isLive('n0'), transactions.isLive('n1')]).toEqual([false, true]);
    second.rollback();
    expect(committed.map(({ meta }) => meta.label)).toEqual(['1']);
    expect([x('n0'), x('n1')]).toEqual([5, 150]);
  });

  it('is nothing when nothing changed, and over when it has ended', () => {
    const { transactions, committed, heard, x } = setup();
    transactions.begin({}).rollback();
    expect(transactions.begin({}).commit()).toBeUndefined();
    const live = transactions.begin({});
    expect(live.update({ nodeChanges: [move('gone', 1)] })).toBeUndefined();
    live.update({ nodeChanges: [select('n0')] });
    live.update({ nodeChanges: [{ id: 'n0', type: 'update', item: {}, unset: ['selected'] }] });
    expect(live.commit()).toBeUndefined();
    heard.length = 0;
    live.rollback();
    expect(live.update({ nodeChanges: [move('n0', 9)] })).toBeUndefined();
    expect(heard).toEqual([]);
    expect(x('n0')).toBe(0);
    expect(committed).toEqual([]);
  });

  it('may be ended by a handler of its own step', () => {
    const { transactions, events, committed, x } = setup();
    const live = transactions.begin({});
    live.update({ nodeChanges: [move('n0', 5)] });
    const end = events.on('nodeChanges', () => {
      end();
      live.rollback();
    });
    expect(live.update({ nodeChanges: [move('n0', 9)] })).toBeUndefined();
    expect(x('n0')).toBe(0);
    expect(committed).toEqual([]);
  });

  it('tells the state when a write-back is due', () => {
    const { transactions, nodes, edges } = setup();
    const live = transactions.begin({});
    live.update({ nodeChanges: [move('n0', 5)], edgeChanges: [select('e0')] });
    const calls: unknown[] = [];
    vi.spyOn(nodes, 'apply').mockImplementation((changes) => calls.push([changes, transactions.isLive('n0')]));
    vi.spyOn(edges, 'apply').mockImplementation((changes) => calls.push([changes, transactions.isLive('e0')]));
    live.commit();
    expect(calls).toEqual([
      [[], false],
      [[], false],
    ]);
  });
});

describe('interceptors', () => {
  const named =
    (name: string, calls: string[]): ChangeInterceptor =>
    (changes, next) => {
      calls.push(name);
      next(changes);
    };

  it('drop, rewrite and add changes of nodes and edges together', () => {
    const { transactions, nodes, edges, nodeChanges } = setup();
    transactions.intercept(({ nodeChanges: own, edgeChanges }, next, meta) => {
      expect(meta.origin).toBe('api');
      const snapped = own
        .filter(({ type }) => type !== 'remove')
        .map((change) => (change.type === 'position' ? { ...change, position: { x: 100, y: 100 } } : change));
      next({ nodeChanges: [...snapped, select('n2')], edgeChanges: [...edgeChanges, select('e1')] });
    });
    transactions.commit({ nodeChanges: [remove('n1'), move('n0', 97)], edgeChanges: [select('e0')] });
    expect(nodes.ids()).toEqual(['n0', 'n1', 'n2']);
    expect(nodes.node('n0')?.position).toEqual({ x: 100, y: 100 });
    expect(nodes.selectedIds()).toEqual(['n2']);
    expect(edges.selectedIds()).toEqual(['e0', 'e1']);
    expect(nodeChanges[0]?.map(({ type }) => type)).toEqual(['position', 'select']);
  });

  it('run in the order of registration, in the injection context of the flow, before the outputs', () => {
    const calls: string[] = [];
    const { transactions, events } = setup({}, [
      provideWireloom(withChangeInterceptors(named('first', calls), named('second', calls))),
      provideWireloom(
        withChangeInterceptors((changes, next) => {
          calls.push(inject(FLOW_ID)());
          next(changes);
        }),
      ),
    ]);
    transactions.intercept(named('added', calls));
    events.on('nodeChanges', () => calls.push('output'));
    transactions.commit({ nodeChanges: [select('n0')] });
    expect(calls).toEqual(['first', 'second', 'of the flow', 'added', 'output']);
  });

  it('end with whoever added them', () => {
    const calls: string[] = [];
    const { transactions } = setup();
    @Component({ template: '', providers: [{ provide: FlowTransactions, useFactory: () => transactions }] })
    class Rule {
      constructor() {
        injectChangeInterceptor(named('rule', calls));
      }
    }
    const fixture = TestBed.createComponent(Rule);
    transactions.commit({ nodeChanges: [select('n0')] });
    fixture.destroy();
    transactions.commit({ nodeChanges: [select('n1')] });
    expect(calls).toEqual(['rule']);
  });

  it('end the write when they leave nothing', () => {
    const { transactions, nodes, heard } = setup();
    const before = nodes.list();
    const end = transactions.intercept(() => undefined);
    expect(transactions.commit({ nodeChanges: [remove('n0')] })).toBeUndefined();
    end();
    transactions.intercept((_, next) => {
      next({ nodeChanges: [], edgeChanges: [] });
    });
    expect(transactions.commit({ nodeChanges: [remove('n0')] })).toBeUndefined();
    expect(nodes.list()).toBe(before);
    expect(heard).toEqual([]);
  });

  it('stop the write when they throw or call next twice, and cannot call it later', () => {
    const { transactions, nodes, heard } = setup();
    const before = nodes.list();
    const write = () => transactions.commit({ nodeChanges: [remove('n0')] });
    const throwing = transactions.intercept(() => {
      throw new Error('Not today.');
    });
    expect(write).toThrow('Not today.');
    throwing();
    const twice = transactions.intercept((changes, next) => {
      next(changes);
      next(changes);
    });
    expect(write).toThrow('may call next() once');
    twice();
    let late = (): void => undefined;
    transactions.intercept((changes, next) => {
      late = () => {
        next(changes);
      };
    });
    expect(write()).toBeUndefined();
    expect(late).toThrow('before it returns');
    expect(nodes.list()).toBe(before);
    expect(heard).toEqual([]);
  });

  it('see each step of a live transaction', () => {
    const { transactions, x } = setup();
    const seen: (boolean | undefined)[] = [];
    transactions.intercept(({ nodeChanges, edgeChanges }, next, { live }) => {
      seen.push(live);
      next({ nodeChanges: nodeChanges.filter(({ id }) => id !== 'n1'), edgeChanges });
    });
    const live = transactions.begin({});
    live.update({ nodeChanges: [move('n0', 5), move('n1', 5)] });
    expect(live.update({ nodeChanges: [move('n1', 6)] })).toBeUndefined();
    expect(live.commit()?.nodeChanges).toEqual([move('n0', 5)]);
    expect(x('n1')).toBe(150);
    expect(seen).toEqual([true, true]);
  });
});

describe('the changesets', () => {
  it('are applied as the handlers leave them', () => {
    const { transactions, nodes, edges, events, committed, x } = setup();
    events.on('nodeChanges', (changes) => {
      expect(x('n0')).toBe(0);
      for (const change of changes.getByType('remove')) changes.remove(change);
      changes.add(select('n2'));
    });
    events.on('edgeChanges', (changes) => {
      changes.clear();
    });
    transactions.commit({ nodeChanges: [remove('n1'), move('n0', 3)], edgeChanges: [select('e0')] });
    expect(nodes.ids()).toEqual(['n0', 'n1', 'n2']);
    expect(nodes.selectedIds()).toEqual(['n2']);
    expect(edges.selectedIds()).toEqual([]);
    expect(committed[0]?.nodeChanges).toEqual([move('n0', 3), select('n2')]);
    expect(committed[0]?.edgeChanges).toEqual([]);
  });

  it('can be emptied', () => {
    const { transactions, nodes, events, committed } = setup();
    const before = nodes.list();
    events.on('nodeChanges', (changes) => {
      changes.clear();
    });
    expect(transactions.commit({ nodeChanges: [remove('n1')] })).toBeUndefined();
    expect(nodes.list()).toBe(before);
    expect(committed).toEqual([]);
  });

  it('have the change types and fields of xyflow', () => {
    const { transactions, nodeChanges } = setup();
    const changes: NodeChange[] = [
      { id: 'new', type: 'add', item: testNode('new', 0, 0) },
      { id: 'n0', type: 'replace', item: testNode('n0', 1, 1) },
      { id: 'n0', type: 'position', position: { x: 1, y: 1 }, dragging: true },
      { id: 'n0', type: 'dimensions', dimensions: { width: 1, height: 1 }, resizing: true, setAttributes: true },
      { id: 'n0', type: 'select', selected: true },
      { id: 'n1', type: 'remove' },
    ];
    transactions.commit({ nodeChanges: changes });
    expect(nodeChanges[0]).toEqual(changes);
  });

  it('are all there is in controlled mode', () => {
    const controlled = signal(true);
    const { transactions, nodes, heard, nodeChanges, x } = setup({ controlled });
    const before = nodes.list();
    expect(transactions.commit({ nodeChanges: [move('n0', 5)] })).toBeUndefined();
    transactions.transact(() => {
      transactions.commit({ nodeChanges: [add(testNode('new', 0, 0))] });
      transactions.commit({ nodeChanges: [move('new', nodes.ids().length)] });
    });
    expect(nodeChanges[1]).toEqual([{ id: 'new', type: 'add', item: { ...testNode('new', 4, 0), dragging: true } }]);
    expect(nodes.list()).toBe(before);
    expect(heard).toEqual(['nodeChanges', 'nodeChanges']);
    controlled.set(false);
    transactions.commit({ nodeChanges: [move('n0', 5)] });
    expect(x('n0')).toBe(5);
  });

  it('take a live transaction back in controlled mode', () => {
    const { transactions, nodes, events, heard, nodeChanges, x } = setup({ controlled: signal(true) });
    const before = nodes.list();
    events.on('nodeChanges', (changes) => {
      nodes.setNodes(changes.applyTo(nodes.list()));
    });
    const live = transactions.begin({});
    expect(live.update({ nodeChanges: [move('n0', 5)] })).toBeUndefined();
    live.update({ nodeChanges: [move('n0', 6), remove('n1'), add(testNode('new', 0, 0))] });
    expect(x('n0')).toBe(6);
    expect(nodes.ids()).toEqual(['n0', 'n2', 'new']);
    expect(transactions.isLive('n0')).toBe(false);
    live.rollback();
    expect(nodeChanges).toHaveLength(3);
    expect(nodes.list()).toEqual(before);
    const second = transactions.begin({});
    second.update({ nodeChanges: [move('n0', 5)] });
    expect(second.commit()).toBeUndefined();
    expect(new Set(heard)).toEqual(new Set(['nodeChanges']));
  });
});
