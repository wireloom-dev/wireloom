import { computed, signal, type WritableSignal } from '@angular/core';
import { MarkerType, type Edge } from '@wireloom/kernel';
import { EdgesState, FlowClock, FlowEvents, FlowTransactions, NodesState } from '../../contracts';
import { FakeClock, FakeNodesState, createFlowInjector, gridNodes } from '../../testing-internal';
import type { FlowErrorEvent } from '../../types';
import { noop } from '../../utils/noop';

/** A flow whose edges are defined by directives. */
function setup() {
  const clock = new FakeClock();
  const injector = createFlowInjector(
    { provide: NodesState, useClass: FakeNodesState },
    { provide: FlowClock, useValue: clock },
  );
  injector.get(NodesState).setNodes(gridNodes(4));
  const state = injector.get(EdgesState);
  const events = injector.get(FlowEvents);
  const errors: FlowErrorEvent[] = [];
  const emitted: string[] = [];
  events.on('flowError', (error) => errors.push(error));
  events.on('flowError', noop);
  events.on('edgeChanges', (changes) => emitted.push(...changes.toArray().map(({ type, id }) => `${type} ${id}`)));
  const declare = (edge: Edge) => {
    const source: WritableSignal<Edge> = signal(edge);
    const detach = state.attach({
      read: source.asReadonly(),
      write: (next) => {
        source.set(next);
      },
    });
    return { source, detach };
  };
  return { clock, state, transactions: injector.get(FlowTransactions), errors, emitted, declare };
}

const edge = (id: string, source = 'n0', target = 'n1', fields: Partial<Edge> = {}): Edge => ({
  id,
  source,
  target,
  ...fields,
});

describe('edges of directives', () => {
  it('have everything the edges of an array have', () => {
    const { state, declare } = setup();
    const read = computed(() => ({
      ids: state.ids(),
      selected: state.selectedIds(),
      markers: state.markers().map(({ id }) => id),
      connections: state.connections({ nodeId: 'n0' }).map(({ edgeId }) => edgeId),
      there: state.endpoints('a') !== undefined,
      list: state.list().length,
    }));
    expect(read()).toEqual({ ids: [], selected: [], markers: [], connections: [], there: false, list: 0 });
    const a = declare(edge('a', 'n0', 'n1', { selected: true, markerEnd: { type: MarkerType.Arrow } }));
    declare(edge('b', 'n2', 'n0'));
    expect(read()).toEqual({
      ids: ['a', 'b'],
      selected: ['a'],
      markers: ['1__type=arrow'],
      connections: ['a', 'b'],
      there: true,
      list: 2,
    });
    a.source.update((value) => ({ ...value, source: 'n3', selected: false }));
    expect(read()).toMatchObject({ selected: [], connections: ['b'], there: true });
    a.detach();
    expect(read()).toMatchObject({ ids: ['b'], there: false, list: 1 });
  });

  it('write a change to the directive and tell the application about the others', () => {
    const { state, transactions, emitted, declare } = setup();
    const { source } = declare(edge('a'));
    state.updateEdge('a', { selected: true });
    state.updateEdgeData('a', { weight: 1 });
    expect(source()).toEqual(edge('a', 'n0', 'n1', { selected: true, data: { weight: 1 } }));
    // They come and go with the template.
    state.addEdges(edge('new'));
    transactions.commit({ edgeChanges: [{ id: 'a', type: 'remove' }] });
    expect(state.ids()).toEqual(['a']);
    expect(emitted).toEqual(['select a', 'data a', 'add new', 'remove a']);
  });

  it('are written after a draft, not in it', () => {
    const { state, transactions, declare } = setup();
    const { source } = declare(edge('a'));
    const before = source();
    transactions.transact(() => {
      state.updateEdge('a', { selected: true });
      expect(state.selectedIds()).toEqual(['a']);
      expect(source()).toBe(before);
    });
    expect(source().selected).toBe(true);
    expect(state.selectedIds()).toEqual(['a']);
  });

  it('stand beside the edges of an array', () => {
    const { state, declare } = setup();
    state.connectArray({ value: signal(undefined), initial: signal([edge('listed')]), write: noop }).sync();
    declare(edge('a', 'n0', 'n2'));
    expect(state.ids()).toEqual(['listed', 'a']);
    expect(state.list().map(({ id }) => id)).toEqual(['listed', 'a']);
    expect(state.connections({ nodeId: 'n0' }).map(({ edgeId }) => edgeId)).toEqual(['listed', 'a']);
  });

  it('are named when they changed, came or went', () => {
    const { state, declare } = setup();
    const a = declare(edge('a'));
    declare(edge('b', 'n1', 'n2'));
    expect(state.takeChangedIds()).toEqual(['a', 'b']);
    const epoch = state.geometryEpoch();
    a.source.update((value) => ({ ...value, label: 'x' }));
    expect([state.takeChangedIds(), state.geometryEpoch()]).toEqual([[], epoch]);
    a.source.update((value) => ({ ...value, target: 'n3' }));
    expect(state.geometryEpoch()).toBeGreaterThan(epoch);
    expect(state.takeChangedIds()).toEqual(['a']);
    a.detach();
    expect(state.takeChangedIds()).toEqual(['a']);
  });
});

describe('one id', () => {
  it('has one source: the second is reported and ignored, and takes over when the first goes', () => {
    const { clock, state, errors, declare } = setup();
    const first = declare(edge('a', 'n0', 'n1', { label: 'first' }));
    declare(edge('a', 'n0', 'n1', { label: 'second' }));
    expect([state.ids(), state.edge('a')?.label]).toEqual([['a'], 'first']);
    clock.advance(16);
    expect(errors.map(({ code }) => code)).toEqual(['102']);
    first.detach();
    expect(state.edge('a')?.label).toBe('second');
  });

  it('is not reported when one directive replaces another', () => {
    const { clock, state, errors, declare } = setup();
    const first = declare(edge('a'));
    declare(edge('a', 'n0', 'n2'));
    first.detach();
    clock.advance(16);
    expect(state.edge('a')?.target).toBe('n2');
    expect(errors).toEqual([]);
  });

  it('is the one of the array before the one of a directive', () => {
    const { clock, state, errors, declare } = setup();
    const listed = [edge('a', 'n0', 'n1', { label: 'listed' })];
    state.connectArray({ value: signal(undefined), initial: signal(listed), write: noop }).sync();
    const { detach } = declare(edge('a', 'n0', 'n1', { label: 'declared' }));
    expect([state.ids(), state.edge('a')?.label]).toEqual([['a'], 'listed']);
    clock.advance(16);
    expect(errors.map(({ code }) => code)).toEqual(['102']);
    detach();
    expect(state.edge('a')?.label).toBe('listed');
  });
});

it('an edge that comes or goes does not look at the ones that are there', () => {
  const { state } = setup();
  let reads = 0;
  const attach = (id: string) => {
    const read = new Proxy(signal(edge(id)).asReadonly(), {
      apply: (target) => {
        reads++;
        return target();
      },
    });
    return state.attach({ read, write: noop });
  };
  const detach = Array.from({ length: 100 }, (_, i) => attach(`e${i.toString()}`));
  // Its id, once each. A look at the whole list would read all of them each time.
  expect(reads).toBe(100);
  expect(state.ids()).toHaveLength(100);
  reads = 0;
  for (const end of detach) end();
  expect(reads).toBe(0);
  expect(state.ids()).toEqual([]);
});
