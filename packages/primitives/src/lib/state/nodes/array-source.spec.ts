import { Component, computed, inject, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Node, NodeChange } from '@wireloom/kernel';
import { FlowEvents, FlowMeasurer, NodesState } from '../../contracts';
import { FlowProvider } from '../../scope/flow-provider';
import { RenderCounter, gridNodes, provideFake, render, testNode } from '../../testing-internal';
import { FLOW_OVERRIDES } from '../../tokens';
import { WlFlow } from '../../flow/wl-flow';
import { WatchedNodes, createNodes, type Mode, type NodesHarness } from './nodes-harness.test-d';

const idsOf = (state: NodesState): string[] => state.list().map(({ id }) => id);

const moved = (node: Node | undefined): number | undefined => node?.position.x;

/** The state a component inside of a flow or beside it gets. */
let seen: NodesState | undefined;
@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    seen = inject(NodesState);
  }
}

describe('the mode matrix (US-101-04)', () => {
  const modes: readonly Mode[] = ['two-way', 'one-way', 'default', 'controlled'];

  it.each(modes)('%s: who has a change after a write', (mode) => {
    const { state, array, written, emitted } = createNodes(gridNodes(2), {}, mode);
    state.updateNode('n0', { position: { x: 7, y: 7 } });
    TestBed.tick();
    expect(emitted).toEqual([[{ id: 'n0', type: 'update', item: { position: { x: 7, y: 7 } } }]]);
    expect({ flow: moved(state.node('n0')), application: moved(array()?.[0]), written: written.length }).toEqual(
      {
        'two-way': { flow: 7, application: 7, written: 1 },
        'one-way': { flow: 7, application: 0, written: 1 },
        default: { flow: 7, application: undefined, written: 1 },
        controlled: { flow: 0, application: 0, written: 0 },
      }[mode],
    );
  });

  it.each(['two-way', 'one-way', 'controlled'] as const)('%s: a new array replaces the nodes', (mode) => {
    const { state, array } = createNodes(gridNodes(2), {}, mode);
    state.updateNode('n0', { position: { x: 7, y: 7 } });
    array.set([testNode('n0', 1, 1), testNode('x', 2, 2)]);
    expect(idsOf(state)).toEqual(['n0', 'x']);
    expect(moved(state.node('n0'))).toBe(1);
  });

  it('default: the array is read once', () => {
    const { state, injector } = createNodes([], {}, 'default');
    const initial = signal<readonly Node[] | undefined>(gridNodes(2));
    const binding = injector
      .get(NodesState)
      .connectArray({ value: signal(undefined), initial, write: () => undefined });
    binding.sync();
    expect(state.ids()).toEqual(['n0', 'n1']);
    initial.set(gridNodes(5));
    TestBed.tick();
    expect(state.ids()).toEqual(['n0', 'n1']);
  });

  it('controlled: the application applies the changes, or does not', () => {
    const { state, array, injector } = createNodes(gridNodes(2), {}, 'controlled');
    injector.get(FlowEvents).on('nodeChanges', (changes) => {
      array.update((nodes) => changes.applyTo(nodes ?? []));
    });
    state.updateNode('n0', { position: { x: 7, y: 7 } });
    expect(moved(state.node('n0'))).toBe(7);
    state.setNodes((nodes) => nodes.slice(1));
    expect(idsOf(state)).toEqual(['n1']);
  });

  it('controlled: a draft is for readers only', () => {
    const { state, transactions, written } = createNodes(gridNodes(1), {}, 'controlled');
    transactions.transact(() => {
      state.updateNode('n0', { position: { x: 7, y: 7 } });
      expect(moved(state.node('n0'))).toBe(7);
    });
    expect(moved(state.node('n0'))).toBe(0);
    expect(written).toEqual([]);
  });

  it('writes back once per frame while a transaction is live, and at its commit', () => {
    const { state, transactions, clock, written } = createNodes(gridNodes(2));
    const drag = transactions.begin({ label: 'drag' });
    const step = (x: number): void => {
      drag.update({ nodeChanges: [{ id: 'n0', type: 'position', position: { x, y: 0 }, dragging: true }] });
      expect(moved(state.node('n0'))).toBe(x);
    };
    step(1);
    step(2);
    step(3);
    expect(written).toHaveLength(0);
    expect(clock.waiting).toBe(1);
    clock.advance(16);
    expect(written.map((nodes) => moved(nodes[0]))).toEqual([3]);
    clock.advance(100);
    expect(written).toHaveLength(1);
    step(4);
    drag.commit();
    expect(written.map((nodes) => moved(nodes[0]))).toEqual([3, 4]);
    expect(clock.waiting).toBe(0);
    clock.advance(100);
    expect(written).toHaveLength(2);
  });

  it('writes back at once what another write changes while a transaction is live', () => {
    const { state, transactions, written, clock } = createNodes(gridNodes(2));
    transactions.begin({}).update({ nodeChanges: [{ id: 'n0', type: 'position', position: { x: 1, y: 0 } }] });
    state.updateNode('n1', { type: 'other' });
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject([{ position: { x: 1 } }, { type: 'other' }]);
    clock.advance(100);
    expect(written).toHaveLength(1);
  });

  describe.each(['two-way', 'one-way'] as const)('%s: an array that arrives in the middle of a drag', (mode) => {
    const drag = () => {
      const harness = createNodes([testNode('a', 0, 0, { type: 'old' }), testNode('b', 0, 0)], {}, mode);
      const live = harness.transactions.begin({ label: 'drag' });
      const step = (x: number): void => {
        live.update({ nodeChanges: [{ id: 'a', type: 'position', position: { x, y: 0 }, dragging: true }] });
      };
      step(10);
      return { ...harness, live, step };
    };

    it('keeps what the drag has written and takes the rest', () => {
      const { state, array, live, step, clock, written } = drag();
      array.set([testNode('a', 500, 500, { type: 'new' }), testNode('b', 70, 0), testNode('c', 0, 0)]);
      expect(state.node('a')).toMatchObject({ type: 'new', position: { x: 10 }, dragging: true });
      expect(moved(state.node('b'))).toBe(70);
      expect(state.ids()).toEqual(['a', 'b', 'c']);
      // The application hears of the difference.
      clock.advance(16);
      expect(written.at(-1)?.[0]).toMatchObject({ type: 'new', position: { x: 10 } });
      step(20);
      expect(moved(state.node('a'))).toBe(20);
      const committed = live.commit();
      expect(committed?.nodeChanges).toMatchObject([{ id: 'a', position: { x: 20, y: 0 } }]);
      expect(moved(written.at(-1)?.[0])).toBe(20);

      array.set([testNode('a', 500, 500)]);
      expect(moved(state.node('a'))).toBe(500);
    });

    it('may remove the dragged node', () => {
      const { state, array, live, step, reported } = drag();
      array.set([testNode('b', 0, 0)]);
      expect(idsOf(state)).toEqual(['b']);
      step(20);
      live.commit();
      expect(state.ids()).toEqual(['b']);
      expect(reported).toEqual([]);
    });

    it('has nothing to keep when it says the same', () => {
      const { state, array, clock, written } = drag();
      clock.advance(16);
      const { length } = written;
      const same = state.list().map((node) => ({ ...node }));
      array.set(same);
      expect(state.node('b')).toBe(same[1]);
      clock.advance(16);
      expect(written).toHaveLength(length);
    });
  });

  it.each<[string, NodeChange, Partial<Node>]>([
    ['a position', { id: 'a', type: 'position', dragging: true }, { dragging: true }],
    ['a selection', { id: 'a', type: 'select', selected: true }, { selected: true }],
    ['data', { id: 'a', type: 'data', data: { done: true } }, { data: { label: 'a', done: true } }],
    ['an update', { id: 'a', type: 'update', item: { zIndex: 4 } }, { zIndex: 4 }],
    [
      'a size',
      { id: 'a', type: 'dimensions', dimensions: { width: 9, height: 8 } },
      { width: 100, height: 40, measured: { width: 9, height: 8 } },
    ],
    [
      'a resize',
      { id: 'a', type: 'dimensions', dimensions: { width: 9, height: 8 }, setAttributes: true, resizing: true },
      { width: 9, height: 8, measured: { width: 9, height: 8 }, resizing: true },
    ],
    [
      'a resize of one side',
      { id: 'a', type: 'dimensions', dimensions: { width: 9, height: 8 }, setAttributes: 'width' },
      { width: 9, height: 40, measured: { width: 9, height: 8 } },
    ],
    ['the end of a resize', { id: 'a', type: 'dimensions', resizing: false }, { resizing: false }],
    ['a replacement', { id: 'a', type: 'replace', item: testNode('a', 6, 6) }, { position: { x: 6, y: 6 } }],
  ])('keeps %s of a live transaction when an array arrives', (_, change, kept) => {
    const { state, array, transactions } = createNodes([testNode('a', 0, 0)]);
    const live = transactions.begin({});
    live.update({ nodeChanges: [change] });
    array.set([testNode('a', 5, 5, { type: 'new' })]);
    expect(state.node('a')).toMatchObject({ type: 'new', ...kept });
    if (change.type !== 'replace') expect(moved(state.node('a'))).toBe(5);
    live.commit();
  });

  it('writes the nodes back when a live transaction is rolled back', () => {
    const { state, transactions, clock, array } = createNodes(gridNodes(1));
    const live = transactions.begin({});
    live.update({ nodeChanges: [{ id: 'n0', type: 'position', position: { x: 9, y: 0 }, dragging: true }] });
    clock.advance(16);
    expect(moved(array()?.[0])).toBe(9);
    live.rollback();
    expect([moved(state.node('n0')), moved(array()?.[0])]).toEqual([0, 0]);
    // Nothing is held any more.
    array.set([testNode('n0', 3, 3)]);
    expect(moved(state.node('n0'))).toBe(3);
  });

  it('takes an array that arrives inside transact over when it is done', () => {
    const { state, array, binding, transactions } = createNodes(gridNodes(1));
    expect(() => {
      transactions.transact(() => {
        state.updateNode('n0', { type: 'draft' });
        array.set([testNode('late', 0, 0)]);
        binding.sync();
        expect(state.node('n0')?.type).toBe('draft');
        throw new Error('stop');
      });
    }).toThrow('stop');
    expect(idsOf(state)).toEqual(['late']);
  });

  it('forgets a dragged field the node does not have any more', () => {
    const { state, array, transactions } = createNodes([testNode('a', 0, 0, { type: 'old' })]);
    transactions.begin({}).update({ nodeChanges: [{ id: 'a', type: 'update', item: {}, unset: ['type'] }] });
    array.set([testNode('a', 5, 5, { type: 'new' })]);
    expect(state.node('a')).not.toHaveProperty('type');
    expect(moved(state.node('a'))).toBe(5);
  });

  it('stops writing back when a listener brings another array', () => {
    const { state, injector } = createNodes([], {}, 'default');
    const first = signal<readonly Node[] | undefined>(gridNodes(1));
    const second: number[] = [];
    let answer = true;
    const own = injector.get(NodesState).connectArray({
      value: first,
      initial: signal(undefined),
      write: () => {
        if (!answer) return;
        answer = false;
        state.addNodes(testNode('answer', 0, 0));
      },
    });
    own.sync();
    injector.get(NodesState).connectArray({
      value: signal(undefined),
      initial: signal(undefined),
      write: (nodes) => second.push(nodes.length),
    });
    state.updateNode('n0', { type: 'x' });
    // Never the older array after the newer one.
    expect(second).toEqual([2]);
  });
});

describe('a new array (US-101-05)', () => {
  it('skips the objects it had, without a look at their fields', () => {
    const watched = new WatchedNodes();
    const nodes = gridNodes(1000).map((node) => watched.watch(node));
    const { state, array } = createNodes(nodes);
    watched.take();
    array.set(nodes.map((node, index) => (index === 500 ? watched.watch(testNode('n500', 1, 1)) : node)));
    expect(moved(state.node('n500'))).toBe(1);
    expect(watched.take()).toEqual(['n500']);
  });

  it('is free when it is the one the flow has written', () => {
    const watched = new WatchedNodes();
    const { state, array, written } = createNodes(gridNodes(100).map((node) => watched.watch(node)));
    state.updateNode('n1', { type: 'x' });
    expect(array()).toBe(written[0]);
    watched.take();
    const list = state.list();
    TestBed.tick();
    expect(state.list()).toBe(list);
    expect(watched.take()).toEqual([]);
  });

  it('counts again when the application goes back to an older one', () => {
    const { state, array, written } = createNodes(gridNodes(1));
    state.updateNode('n0', { type: 'first' });
    const [older] = written;
    array.set([testNode('n0', 0, 0, { type: 'second' })]);
    expect(state.node('n0')?.type).toBe('second');
    array.set(older);
    expect(state.node('n0')?.type).toBe('first');
  });

  it('adds, removes and orders in one pass', () => {
    const { state, array } = createNodes(gridNodes(4));
    const [n0, n1, , n3] = array() ?? [];
    if (!n0 || !n1 || !n3) throw new Error('no nodes');
    let runs = 0;
    const ids = computed(() => {
      runs += 1;
      return state.ids();
    });
    ids();
    array.set([n3, testNode('x', 0, 0), n1, n0]);
    TestBed.tick();
    expect(ids()).toEqual(['n3', 'x', 'n1', 'n0']);
    expect(runs).toBe(2);
    expect(state.node('n2')).toBeUndefined();
    expect(state.node('n3')).toBe(n3);
  });

  it('refreshes the one view whose node was replaced', async () => {
    const renders = new RenderCounter();
    // The page is the application: it makes the flow and owns the array.
    let harness: NodesHarness | undefined;
    @Component({ selector: 'app-node', template: '{{ count() }}{{ place() }}' })
    class NodeView {
      readonly id = input.required<string>();
      protected readonly place = computed(() => harness?.state.geometry(this.id())?.positionAbsolute.x);
      protected count(): string {
        return renders.count(this.id());
      }
    }
    @Component({
      selector: 'app-page',
      imports: [NodeView],
      template: '@for (id of ids(); track id) {<app-node [id]="id" />}',
    })
    class Page {
      private readonly flow = (harness = createNodes(gridNodes(20)));
      protected readonly ids = this.flow.state.ids;
    }
    const { fixture, host } = await render(Page);
    renders.take();
    harness?.array.update((nodes) => nodes?.map((node) => (node.id === 'n7' ? testNode('n7', 1234, 0) : node)));
    await fixture.whenStable();
    expect(renders.take()).toEqual({ n7: 1 });
    expect(host.textContent).toContain('1234');
  });
});

describe('an array nobody has delivered (US-101-06)', () => {
  it('is taken over before a read and before a write', () => {
    const { state, array } = createNodes(gridNodes(1));
    array.set([testNode('a', 1, 1)]);
    expect(state.internalNode('a')?.internals.positionAbsolute).toEqual({ x: 1, y: 1 });
    array.set([testNode('b', 2, 2)]);
    state.updateNode('b', { type: 'x' });
    expect(array()).toMatchObject([{ id: 'b', type: 'x' }]);
  });

  it.each([
    ['node', (state: NodesState) => state.node('a')],
    ['geometry', (state: NodesState) => state.geometry('a')],
    ['handles', (state: NodesState) => state.handles('a')],
    ['measured', (state: NodesState) => state.measured('a')],
    ['children', (state: NodesState) => state.children('a')[0]],
    ['internalNode', (state: NodesState) => state.internalNode('a')],
    ['list', (state: NodesState) => state.list().find(({ id }) => id === 'a')],
    ['lookup', (state: NodesState) => state.lookup().get('a')],
    ['takeChangedIds', (state: NodesState) => state.takeChangedIds().find((id) => id === 'a')],
  ])('is there for %s()', (_, read) => {
    const { state, array } = createNodes(gridNodes(1));
    array.set([testNode('a', 1, 1, { measured: { width: 1, height: 1 } }), testNode('b', 1, 1, { parentId: 'a' })]);
    expect(read(state)).toBeDefined();
  });

  it('is not looked for again by each read', () => {
    const { state } = createNodes(gridNodes(1));
    const nodes = signal<Node[]>([testNode('a', 1, 1)]);
    const value = vi.fn(nodes);
    state.connectArray({ value: Object.assign(value, nodes), initial: signal(undefined), write: () => undefined });
    expect(moved(state.node('a'))).toBe(1);
    value.mockClear();
    for (let reads = 0; reads < 100; reads += 1) state.node('a');
    expect(value).not.toHaveBeenCalled();
    nodes.set([testNode('a', 2, 2)]);
    expect(moved(state.node('a'))).toBe(2);
  });

  it('is not taken over inside a computed, which sees it after the pass', () => {
    const { state, array } = createNodes(gridNodes(1));
    const first = computed(() => state.list()[0]?.id);
    array.set([testNode('a', 1, 1)]);
    expect(first()).toBe('n0');
    TestBed.tick();
    expect(first()).toBe('a');
  });

  it('reaches the state when the page has set its signal and nothing has run yet', async () => {
    @Component({
      selector: 'app-page',
      imports: [FlowProvider, Probe],
      template: '<wl-flow-provider><app-probe /></wl-flow-provider>',
    })
    class Page {}
    await render(Page);
    const state = seen;
    const nodes = signal<Node[]>([]);
    state?.connectArray({
      value: nodes,
      initial: signal(undefined),
      write: (next) => {
        nodes.set(next);
      },
    });
    nodes.set([testNode('late', 3, 4)]);
    expect(state?.internalNode('late')?.internals.positionAbsolute).toEqual({ x: 3, y: 4 });
  });
});

describe('the end of a flow (US-100-01)', () => {
  it('takes the nodes of its array along', () => {
    const { state, binding, written, array } = createNodes(gridNodes(2));
    state.setMeasurements([{ id: 'n0', dimensions: { width: 7, height: 7 } }]);
    binding.destroy();
    binding.destroy();
    expect([state.ids(), state.list(), state.arrayConnected()]).toEqual([[], [], false]);
    array.set(gridNodes(5));
    TestBed.tick();
    expect(state.ids()).toEqual([]);
    expect(written).toEqual([]);
  });

  it('leaves the nodes of another array alone', () => {
    const { state, binding } = createNodes(gridNodes(2));
    const other = state.connectArray({
      value: signal(gridNodes(3)),
      initial: signal(undefined),
      write: () => undefined,
    });
    other.sync();
    binding.destroy();
    expect(state.ids()).toHaveLength(3);
    expect(state.arrayConnected()).toBe(true);
  });

  it('hands an empty state to the next flow under a provider', async () => {
    @Component({
      selector: 'app-page',
      imports: [FlowProvider, Probe, WlFlow],
      template: `
        <wl-flow-provider [initialNodes]="nodes">
          <app-probe />
          @if (shown()) {
            <div wlFlow></div>
          }
        </wl-flow-provider>
      `,
    })
    class Page {
      readonly nodes = gridNodes(2);
      readonly shown = signal(true);
    }
    const { fixture, component } = await render(Page, [
      { provide: FLOW_OVERRIDES, useValue: [provideFake(FlowMeasurer, { observeContainer: () => () => undefined })] },
    ]);
    const state = seen;
    state?.updateNode('n0', { selected: true });
    state?.setMeasurements([{ id: 'n0', dimensions: { width: 7, height: 7 } }]);
    expect(state?.selectedIds()).toEqual(['n0']);
    component.shown.set(false);
    await fixture.whenStable();
    expect([state?.ids(), state?.selectedIds(), state?.nodesInitialized()]).toEqual([[], [], false]);
    component.shown.set(true);
    await fixture.whenStable();
    expect(state?.ids()).toEqual([]);
    state?.setNodes([testNode('n0', 0, 0)]);
    expect(state?.measured('n0')).toBeUndefined();
  });

  it('writes nothing back after it', () => {
    const { transactions, clock, binding, written } = createNodes(gridNodes(1));
    transactions.begin({}).update({ nodeChanges: [{ id: 'n0', type: 'position', position: { x: 1, y: 0 } }] });
    binding.destroy();
    clock.advance(100);
    expect(written).toEqual([]);
  });
});
