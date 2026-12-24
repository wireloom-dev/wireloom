import { computed, runInInjectionContext, signal, type Injector, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Node } from '@wireloom/kernel';
import { FlowDiagnostics, FlowEvents, FlowTransactions, NodesState } from '../../contracts';
import { createFlowInjector, nestedNodes, provideFake, testNode } from '../../testing-internal';
import { injectInternalNodes, injectNode, injectNodes } from './inject-nodes';
import { createNodes } from './nodes-harness.test-d';
import { startNodes } from './start-nodes';

/** What `wlNode` of the declarative mode does: a signal of its inputs, and a write that sets them. */
function directive(node: Node) {
  const own = signal(node);
  const writes: Node[] = [];
  return {
    own,
    writes,
    source: {
      read: own.asReadonly(),
      write: (next: Node) => {
        writes.push(next);
        own.set(next);
      },
    },
  };
}

function declarative(nodes: readonly Node[]): {
  injector: Injector;
  state: NodesState;
  reported: string[];
  directives: Record<string, WritableSignal<Node>>;
  detach: Record<string, () => void>;
} {
  const reported: string[] = [];
  const injector = createFlowInjector(
    provideFake(FlowDiagnostics, { report: (code) => reported.push(code), log: () => undefined }),
  );
  const state = injector.get(NodesState);
  runInInjectionContext(injector, startNodes);
  const directives: Record<string, WritableSignal<Node>> = {};
  const detach: Record<string, () => void> = {};
  for (const node of nodes) {
    const { own, source } = directive(node);
    directives[node.id] = own;
    detach[node.id] = state.attach(source);
  }
  return { injector, state, reported, directives, detach };
}

/** Once each, as the real diagnostics report them. */
const codes = (reported: readonly string[]): string[] => [...new Set(reported)].map((line) => line.slice(0, 3));

describe('nodes of directives (US-101-11)', () => {
  it('have the geometry and the indexes nodes of an array have', () => {
    const nodes = nestedNodes().map((node) => (node.id === 'b' ? { ...node, selected: true } : node));
    const { state, injector } = declarative(nodes);
    const array = createNodes(nodes).state;
    expect(state.arrayConnected()).toBe(false);
    expect(state.ids()).toEqual(array.ids());
    for (const { id } of nodes) {
      expect(state.geometry(id)).toEqual(array.geometry(id));
      expect(state.children(id)).toEqual(array.children(id));
      expect(state.handles(id)).toEqual(array.handles(id));
    }
    expect(state.selectedIds()).toEqual(['b']);
    const read = runInInjectionContext(injector, () => ({
      all: injectNodes(),
      one: injectNode('a'),
      internal: injectInternalNodes(),
    }));
    expect(read.all()).toEqual(nodes);
    expect(read.one()?.id).toBe('a');
    expect(read.internal()).toHaveLength(5);
  });

  it('are followed when the directive changes, and written through it', () => {
    const { state, directives, injector } = declarative(nestedNodes());
    state.takeChangedIds();
    const epoch = state.geometryEpoch();
    const place = computed(() => state.geometry('a1')?.positionAbsolute);
    const children = state.children('group');
    place();
    directives['group']?.update((node) => ({ ...node, position: { x: 0, y: 0 } }));
    expect(place()).toEqual({ x: 30, y: 30 });
    expect(state.children('group')).toBe(children);
    expect(state.geometryEpoch()).toBeGreaterThan(epoch);
    expect([...state.takeChangedIds()].sort()).toEqual(['a', 'a1', 'b', 'group']);
    expect(state.takeChangedIds()).toEqual([]);

    state.updateNode('a1', { hidden: true, parentId: 'free' });
    expect(directives['a1']?.()).toMatchObject({ hidden: true, parentId: 'free' });
    expect(state.hiddenIds()).toEqual(['a1']);
    expect([state.children('a'), state.children('free')]).toEqual([[], ['a1']]);
    injector.get(FlowTransactions).commit({ nodeChanges: [{ id: 'b', type: 'select', selected: true }] });
    expect(state.selectedIds()).toEqual(['b']);
  });

  it('come and go with the template: an add and a remove are only emitted', () => {
    const { state, detach, injector } = declarative(nestedNodes());
    const emitted: string[] = [];
    injector.get(FlowEvents).on('nodeChanges', (changes) => {
      emitted.push(...changes.toArray().map(({ type }) => type));
    });
    state.addNodes(testNode('new', 0, 0));
    injector.get(FlowTransactions).commit({ nodeChanges: [{ id: 'free', type: 'remove' }] });
    expect(emitted).toEqual(['add', 'remove']);
    expect(state.ids()).toEqual(['group', 'a', 'a1', 'b', 'free']);
    state.takeChangedIds();
    detach['free']?.();
    detach['free']?.();
    expect(state.ids()).toEqual(['group', 'a', 'a1', 'b']);
    expect(state.node('free')).toBeUndefined();
    expect(state.takeChangedIds()).toEqual(['free']);
  });

  it('show a draft without touching the directive', () => {
    const { state, directives, injector } = declarative(nestedNodes());
    const before = state.list();
    const transactions = injector.get(FlowTransactions);
    expect(() => {
      transactions.transact(() => {
        state.updateNode('a', { selected: true, position: { x: 0, y: 0 } });
        transactions.commit({ nodeChanges: [{ id: 'free', type: 'remove' }] });
        expect(state.selectedIds()).toEqual(['a']);
        expect(state.ids()).not.toContain('free');
        expect(directives['a']?.().selected).toBeUndefined();
        throw new Error('stop');
      });
    }).toThrow('stop');
    expect(state.list()).toEqual(before);
    expect(state.selectedIds()).toEqual([]);
    transactions.transact(() => {
      state.updateNode('a', { selected: true });
    });
    expect(directives['a']?.().selected).toBe(true);
  });

  it('are measured like any other', () => {
    const { state, directives } = declarative([{ id: 'a', position: { x: 0, y: 0 }, data: {} }]);
    expect(state.nodesInitialized()).toBe(false);
    state.takeChangedIds();
    state.setMeasurements([{ id: 'a', dimensions: { width: 5, height: 6 } }]);
    expect(state.nodesInitialized()).toBe(true);
    expect(state.takeChangedIds()).toEqual(['a']);
    directives['a']?.update((node) => ({ ...node, type: 'x' }));
    expect(state.measured('a')).toEqual({ width: 5, height: 6 });
    expect(state.takeChangedIds()).toEqual([]);
  });

  it('stand next to the nodes of an array', () => {
    const { state, written } = createNodes([testNode('a', 10, 10)]);
    const { source, own } = directive(testNode('child', 1, 1, { parentId: 'a' }));
    const end = state.attach(source);
    expect(state.ids()).toEqual(['a', 'child']);
    expect(state.children('a')).toEqual(['child']);
    expect(state.geometry('child')?.positionAbsolute).toEqual({ x: 11, y: 11 });
    state.updateNode('child', { type: 'x' });
    expect(own().type).toBe('x');
    // The array of the application has its own nodes only.
    expect(written.flat().map(({ id }) => id)).not.toContain('child');
    end();
    expect(state.children('a')).toEqual([]);
  });
});

describe('an id with two sources (US-101-11)', () => {
  it('has the first directive until it ends, and is reported', () => {
    const { state, reported } = declarative([testNode('a', 1, 1)]);
    const second = directive(testNode('a', 2, 2));
    const end = state.attach(second.source);
    expect(state.node('a')?.position.x).toBe(1);
    TestBed.tick();
    expect(reported).toEqual(['102']);
    end();
    expect(state.node('a')?.position.x).toBe(1);
  });

  it('hands over when a directive is replaced, without a report', () => {
    const { state, reported, detach } = declarative([testNode('a', 1, 1)]);
    state.setMeasurements([{ id: 'a', dimensions: { width: 7, height: 7 } }]);
    state.attach(directive(testNode('a', 2, 2)).source);
    detach['a']?.();
    TestBed.tick();
    expect(state.node('a')?.position.x).toBe(2);
    expect(state.measured('a')).toEqual({ width: 7, height: 7 });
    expect(reported).toEqual([]);
  });

  it('is the one of the array, whichever comes first', () => {
    const harness = createNodes([testNode('a', 1, 1)]);
    const { state, array, reported, injector } = harness;
    runInInjectionContext(injector, startNodes);
    state.attach(directive(testNode('a', 2, 2)).source);
    state.attach(directive(testNode('b', 2, 2)).source);
    expect(state.node('a')?.position.x).toBe(1);
    TestBed.tick();
    expect(codes(reported)).toEqual(['102']);
    array.set([testNode('a', 1, 1), testNode('b', 1, 1)]);
    expect(state.node('b')?.position.x).toBe(1);
    expect(state.ids()).toEqual(['a', 'b']);
    TestBed.tick();
    expect(codes(reported)).toEqual(['102', '102']);
    array.set([]);
    expect(state.node('a')?.position.x).toBe(2);
    expect(state.ids()).toEqual(['a', 'b']);
  });
});

it('a hundred nodes that come together are told once to those who wait for an id', () => {
  const { state } = declarative([]);
  const { nodes } = state as unknown as { nodes: { arrivals: WritableSignal<number> } };
  // Each write goes through everybody who waits, which in the first render is every node and every edge.
  const told = vi.spyOn(nodes.arrivals, 'update');
  const attach = (from: number): void => {
    for (let i = from; i < from + 100; i++) state.attach(directive(testNode(`n${i.toString()}`, i, 0)).source);
  };
  const last = computed(() => state.node('n199')?.position.x);
  attach(0);
  expect(told).not.toHaveBeenCalled();
  expect(last()).toBeUndefined();
  attach(100);
  expect(told).toHaveBeenCalledTimes(1);
  expect(last()).toBe(199);
});

describe('problems of directives', () => {
  it('are reported after the template has run', () => {
    const { reported, state, directives } = declarative([
      testNode('child', 1, 1, { parentId: 'gone' }),
      testNode('alone', 0, 0, { extent: 'parent' }),
      testNode('x', 1, 0, { parentId: 'y' }),
      testNode('y', 2, 0, { parentId: 'x' }),
    ]);
    expect(reported).toEqual([]);
    TestBed.tick();
    expect([...reported].sort()).toEqual(['005', '103', '104']);
    expect(state.geometry('x')?.positionAbsolute.x).toBe(1);
    directives['y']?.set(testNode('y', 2, 0));
    expect(state.geometry('x')?.positionAbsolute.x).toBe(3);
  });

  it('are none when the parent comes later in the template', () => {
    const { reported } = declarative([...nestedNodes()].reverse());
    TestBed.tick();
    expect(reported).toEqual([]);
  });
});
