import {
  Component,
  Directive,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
  type OnChanges,
  type OnDestroy,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, EdgeChange } from '@wireloom/kernel';
import { EdgesState, FlowClock, FlowEvents, FlowTransactions, NodesState } from '../../contracts';
import { WlFlow } from '../../flow';
import { FakeClock, FakeNodesState, chainEdges, createFlowInjector, gridNodes, render } from '../../testing-internal';
import { FLOW_OVERRIDES } from '../../tokens';
import { noop } from '../../utils/noop';

const nodes = gridNodes(4);
const select = (id: string, selected = true): EdgeChange => ({ id, type: 'select', selected });
const label = (id: string, text: string): EdgeChange => ({ id, type: 'update', item: { label: text } });
const labels = (edges: readonly Edge[] | undefined) => edges?.map((edge) => edge.label ?? '-');

/** What `<wire-loom>` does with its edges. */
@Component({
  selector: 'app-flow',
  template: '{{ drawn() }}',
  hostDirectives: [{ directive: WlFlow, inputs: ['controlled'] }],
})
class Flow implements OnChanges, OnDestroy {
  readonly edges = model<Edge[]>();
  readonly defaultEdges = input<Edge[]>();
  readonly state = inject(EdgesState);
  readonly transactions = inject(FlowTransactions);
  readonly events = inject(FlowEvents);
  written = 0;
  protected readonly drawn = computed(() => labels(this.state.list())?.join(' '));
  private readonly binding = this.state.connectArray({
    value: this.edges,
    initial: this.defaultEdges,
    write: (edges) => {
      this.written += 1;
      this.edges.set(edges);
    },
  });
  ngOnChanges(): void {
    this.binding.sync();
  }
  ngOnDestroy(): void {
    this.binding.destroy();
  }
}

@Directive()
abstract class Page {
  readonly edges = signal(chainEdges(nodes));
  readonly flow = viewChild.required(Flow);
  readonly changes: EdgeChange[][] = [];
}
@Component({ imports: [Flow], template: '<app-flow [(edges)]="edges" />' })
class TwoWay extends Page {}
@Component({ imports: [Flow], template: '<app-flow [edges]="edges()" />' })
class OneWay extends Page {}
@Component({ imports: [Flow], template: '<app-flow [defaultEdges]="edges()" />' })
class Default extends Page {}
@Component({ imports: [Flow], template: '<app-flow [edges]="edges()" controlled />' })
class Controlled extends Page {}

const fakes = { provide: FLOW_OVERRIDES, useValue: [{ provide: NodesState, useClass: FakeNodesState }] };

async function open(page: new () => Page) {
  const { fixture, component, host } = await render(page, [fakes]);
  const flow = component.flow();
  flow.events.on('edgeChanges', (changes) => component.changes.push(changes.toArray()));
  return { fixture, component, host, flow, state: flow.state };
}

describe('the modes of an array', () => {
  it.each([
    { mode: 'two-way', page: TwoWay, applied: true, written: true, replaced: true },
    { mode: 'one-way', page: OneWay, applied: true, written: false, replaced: true },
    { mode: 'default', page: Default, applied: true, written: false, replaced: false },
    { mode: 'controlled', page: Controlled, applied: false, written: false, replaced: true },
  ])('$mode: applied $applied, written back $written, replaced $replaced', async (expected) => {
    const { fixture, component, host, flow, state } = await open(expected.page);
    const own = component.edges();
    expect(host.textContent).toBe('- - -');

    state.updateEdge('e0', { label: 'flow' });
    expect(component.changes).toEqual([[label('e0', 'flow')]]);
    expect(state.edge('e0')?.label).toBe(expected.applied ? 'flow' : undefined);
    expect(component.edges()[0]?.label).toBe(expected.written ? 'flow' : undefined);
    expect(own).toEqual(chainEdges(nodes));
    await fixture.whenStable();
    expect(host.textContent).toBe(expected.applied ? 'flow - -' : '- - -');
    expect(flow.written).toBe(expected.applied ? 1 : 0);

    component.edges.update((edges) => edges.map((edge) => ({ ...edge, label: 'mine' })));
    await fixture.whenStable();
    expect(host.textContent).toBe(expected.replaced ? 'mine mine mine' : 'flow - -');
    // Taking over an array writes nothing back.
    expect(flow.written).toBe(expected.applied ? 1 : 0);
  });

  it('controlled follows the application when it applies the changes', async () => {
    const { fixture, component, flow, state } = await open(Controlled);
    flow.events.on('edgeChanges', (changes) => {
      component.edges.update((edges) => changes.applyTo(edges));
    });
    state.updateEdge('e1', { label: 'x' });
    await fixture.whenStable();
    expect(labels(state.list())).toEqual(['-', 'x', '-']);
  });
});

describe('an array', () => {
  it('that comes back after a write changes nothing', async () => {
    const { fixture, state } = await open(TwoWay);
    const list = computed(() => state.list());
    state.updateEdge('e0', { label: 'x' });
    const before = list();
    await fixture.whenStable();
    expect(list()).toBe(before);
  });

  it('that the application had before can be passed again', async () => {
    const { fixture, component, state } = await open(TwoWay);
    const first = component.edges();
    state.updateEdge('e0', { label: 'x' });
    const second = component.edges();
    await fixture.whenStable();
    for (const [edges, text] of [
      [first, '-'],
      [second, 'x'],
      [first, '-'],
    ] as const) {
      component.edges.set(edges);
      await fixture.whenStable();
      expect(labels(state.list())).toEqual([text, '-', '-']);
    }
  });

  it('with one new object tells only the readers of that edge', async () => {
    const { fixture, component, state } = await open(TwoWay);
    const runs: string[] = [];
    const readers = state.ids().map((id) =>
      computed(() => {
        runs.push(id);
        return state.edge(id);
      }),
    );
    const read = () => {
      runs.length = 0;
      for (const reader of readers) reader();
      return runs;
    };
    expect(read()).toEqual(['e0', 'e1', 'e2']);
    component.edges.update((edges) => edges.map((edge) => (edge.id === 'e1' ? { ...edge, label: 'x' } : edge)));
    await fixture.whenStable();
    expect(read()).toEqual(['e1']);
  });

  it('that is set without the template is there on the next read, and drawn later', async () => {
    const { fixture, host, flow, state } = await open(TwoWay);
    flow.edges.set([{ id: 'new', source: 'n0', target: 'n1', label: 'new' }]);
    // A template must not write, so it sees what is there.
    expect(computed(() => state.list().length)()).toBe(3);
    expect(state.edge('new')?.label).toBe('new');
    flow.edges.set([{ id: 'newer', source: 'n0', target: 'n1', label: 'newer' }]);
    await fixture.whenStable();
    expect(host.textContent).toBe('newer');
  });

  it('is the base of a write that comes before change detection', async () => {
    const { component, flow, state } = await open(TwoWay);
    flow.edges.set([{ id: 'new', source: 'n0', target: 'n1' }]);
    state.addEdges({ id: 'more', source: 'n0', target: 'n1' });
    expect(component.edges().map(({ id }) => id)).toEqual(['new', 'more']);
  });

  it('belongs to the application: changing it does not change the flow', async () => {
    const { component, state } = await open(TwoWay);
    component.edges().length = 0;
    expect(state.list()).toHaveLength(3);
    state.updateEdge('e0', { label: 'x' });
    component.edges().pop();
    expect(state.list()).toHaveLength(3);
  });
});

/** Arrays connected by hand, with a clock to move. */
function connected() {
  const clock = new FakeClock();
  const injector = createFlowInjector(
    { provide: NodesState, useClass: FakeNodesState },
    { provide: FlowClock, useValue: clock },
  );
  const state = injector.get(EdgesState);
  const transactions = injector.get(FlowTransactions);
  const array = signal<readonly Edge[] | undefined>(chainEdges(nodes));
  const written: (readonly Edge[])[] = [];
  const binding = state.connectArray({
    value: array,
    initial: signal(undefined),
    write: (edges) => {
      written.push(edges);
      array.set(edges);
    },
  });
  binding.sync();
  return { clock, state, transactions, array, written, binding };
}

describe('a live transaction', () => {
  it('writes back once per frame and when it is committed', () => {
    const { clock, state, transactions, array, written } = connected();
    const live = transactions.begin({});
    for (const text of ['a', 'b', 'c']) live.update({ edgeChanges: [label('e0', text)] });
    expect(state.edge('e0')?.label).toBe('c');
    expect(written).toHaveLength(0);
    clock.advance(16);
    expect(written.map(labels)).toEqual([['c', '-', '-']]);
    clock.advance(16);
    expect(written).toHaveLength(1);
    live.update({ edgeChanges: [label('e0', 'd')] });
    live.commit();
    expect(labels(array())).toEqual(['d', '-', '-']);
    expect([written.length, clock.waiting]).toEqual([2, 0]);
  });

  it('keeps the fields it has written when an array comes meanwhile, and gives way in the others', () => {
    const { clock, state, transactions, array, written, binding } = connected();
    const live = transactions.begin({});
    live.update({ edgeChanges: [label('e0', 'live')] });
    const passed = chainEdges(nodes).map((edge) => ({ ...edge, label: 'passed', animated: true }));
    array.set([...passed, { id: 'more', source: 'n0', target: 'n2' }]);
    binding.sync();
    expect(labels(state.list())).toEqual(['live', 'passed', 'passed', '-']);
    expect(state.edge('e0')?.animated).toBe(true);
    // The application hears that it was overruled.
    clock.advance(16);
    expect(labels(written.at(-1))).toEqual(['live', 'passed', 'passed', '-']);
    live.commit();
    array.set(passed);
    binding.sync();
    expect(labels(state.list())).toEqual(['passed', 'passed', 'passed']);
  });

  it('may meet an array without its edge, or with the same values', () => {
    const { clock, state, transactions, array, written, binding } = connected();
    const live = transactions.begin({});
    live.update({ edgeChanges: [label('e0', 'live'), select('e1')] });
    clock.advance(16);
    array.set(state.list().map((edge) => ({ ...edge })));
    binding.sync();
    array.set(state.list().slice(1));
    binding.sync();
    expect(state.ids()).toEqual(['e1', 'e2']);
    clock.advance(16);
    expect(written).toHaveLength(1);
    live.commit();
  });

  it('that is taken back leaves the array as it was', () => {
    const { clock, state, transactions, array } = connected();
    const live = transactions.begin({});
    live.update({ edgeChanges: [label('e0', 'live')] });
    clock.advance(16);
    expect(labels(array())).toEqual(['live', '-', '-']);
    live.rollback();
    clock.advance(16);
    expect(labels(state.list())).toEqual(['-', '-', '-']);
    expect(labels(array())).toEqual(['-', '-', '-']);
  });
});

describe('several arrays', () => {
  it('are filled from by the last one that had something', () => {
    const { state, array, binding } = connected();
    const seed = state.connectArray({ value: signal(undefined), initial: signal([]), write: noop });
    const nothing = state.connectArray({ value: signal(undefined), initial: signal(undefined), write: noop });
    nothing.sync();
    expect(state.ids()).toHaveLength(3);
    seed.sync();
    expect(state.ids()).toEqual([]);
    array.set(chainEdges(nodes));
    binding.sync();
    expect(state.ids()).toHaveLength(3);
    seed.sync();
    seed.destroy();
    nothing.destroy();
    expect(state.ids()).toHaveLength(3);
    expect(state.arrayConnected()).toBe(true);
    binding.destroy();
    expect([state.ids(), state.arrayConnected()]).toEqual([[], false]);
  });

  it('take an initial array that comes with the inputs, but not one that comes later', () => {
    const { state } = connected();
    const initial = signal<Edge[] | undefined>(undefined);
    const binding = state.connectArray({ value: signal(undefined), initial, write: noop });
    // Read before the inputs are there.
    expect(state.list()).toHaveLength(3);
    initial.set([{ id: 'initial', source: 'n0', target: 'n1' }]);
    binding.sync();
    expect(state.ids()).toEqual(['initial']);
    initial.set([]);
    binding.sync();
    expect(state.ids()).toEqual(['initial']);
  });

  it('wait until a draft is over', () => {
    const { state, transactions, array } = connected();
    transactions.transact(() => {
      state.updateEdge('e0', { label: 'draft' });
      array.set([{ id: 'new', source: 'n0', target: 'n1' }]);
      expect(state.ids()).toEqual(['e0', 'e1', 'e2']);
    });
    expect(state.ids()).toEqual(['new']);
  });
});

it('follows its array until it is disconnected', () => {
  const { state, array, binding } = connected();
  array.set([]);
  TestBed.tick();
  expect(computed(() => state.ids())()).toEqual([]);
  binding.destroy();
  array.set(chainEdges(nodes));
  TestBed.tick();
  expect(state.ids()).toEqual([]);
});
