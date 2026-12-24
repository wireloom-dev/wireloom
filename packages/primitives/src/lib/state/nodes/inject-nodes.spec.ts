import { Component, computed, inject, runInInjectionContext, signal, type Signal } from '@angular/core';
import { FlowMeasurer, NodesState } from '../../contracts';
import { WlFlow } from '../../flow/wl-flow';
import { FlowProvider } from '../../scope/flow-provider';
import { nestedNodes, provideFake, render, testNode } from '../../testing-internal';
import { FLOW_OVERRIDES } from '../../tokens';
import {
  injectInternalNode,
  injectInternalNodes,
  injectNode,
  injectNodes,
  injectNodesData,
  injectNodesInitialized,
} from './index';
import { createNodes } from './nodes-harness.test-d';

/** The nodes `a` and `b`, and what a function of this directory gives inside of the flow. */
function inFlow<T>(fn: () => T) {
  const harness = createNodes([testNode('a', 0, 0), testNode('b', 5, 5, { hidden: true, type: 'task' })]);
  return { ...harness, value: runInInjectionContext(harness.injector, fn) };
}

/** How often a signal has notified since the last call. */
function notifications(source: Signal<unknown>): () => number {
  let runs = 0;
  const reader = computed(() => {
    runs += 1;
    source();
    return runs;
  });
  reader();
  return () => {
    const before = runs;
    reader();
    return runs - before;
  };
}

describe('injectNodesData (US-101-09, mirror of nodes-data-hooks.spec.ts)', () => {
  it('does not notify when the node moves or is selected, and does when its data changes', () => {
    const { state, value } = inFlow(() => ({ one: injectNodesData('a'), many: injectNodesData(['a', 'b']) }));
    const [one, many] = [notifications(value.one), notifications(value.many)];
    const first = value.one();
    state.updateNode('a', { position: { x: 10, y: 0 } });
    state.updateNode('a', { selected: true });
    expect([one(), many()]).toEqual([0, 0]);
    expect(value.one()).toBe(first);
    state.updateNodeData('a', { value: 'updated' });
    expect([one(), many()]).toEqual([1, 1]);
    expect(value.one()).toEqual({ id: 'a', type: undefined, data: { label: 'a', value: 'updated' } });
    state.updateNodeData('b', { value: 'x' });
    expect([one(), many()]).toEqual([0, 1]);
  });

  it('is null without an id and for an unknown node', () => {
    const id = signal<string | null | undefined>(undefined);
    const { state, value } = inFlow(() => injectNodesData(id));
    expect(value()).toBeNull();
    id.set('gone');
    expect(value()).toBeNull();
    state.addNodes(testNode('gone', 0, 0));
    expect(value()?.id).toBe('gone');
    id.set(null);
    expect(value()).toBeNull();
    id.set('');
    expect(value()).toBeNull();
  });

  it('is a list for a list, without unknown nodes, and keeps the entries that stay', () => {
    const ids = signal<readonly string[]>(['a', 'x', 'b']);
    const { value } = inFlow(() => injectNodesData(ids));
    expect(value().map(({ id, type }) => [id, type])).toEqual([
      ['a', undefined],
      ['b', 'task'],
    ]);
    const [, b] = value();
    ids.set(['b']);
    expect(value()).toEqual([b]);
    ids.set([]);
    expect(value()).toEqual([]);
  });
});

describe('the other inject functions (US-101-09)', () => {
  it('notify of what they show, and of nothing else', () => {
    const { state, value } = inFlow(() => ({
      node: injectNode('a'),
      internal: injectInternalNode(signal('a')),
      nodes: injectNodes(),
      internals: injectInternalNodes(),
    }));
    const heard = Object.values(value).map(notifications);
    const take = () => heard.map((read) => read());
    state.updateNode('b', { type: 'x' });
    expect(take()).toEqual([0, 0, 1, 1]);
    state.updateNode('a', { position: { x: 1, y: 1 } });
    expect(take()).toEqual([1, 1, 1, 1]);
    state.setMeasurements([{ id: 'a', dimensions: { width: 7, height: 7 } }]);
    expect(take()).toEqual([0, 1, 0, 1]);
    expect(value.internal()?.measured).toEqual({ width: 7, height: 7 });
    expect(value.nodes()).toHaveLength(2);
    expect(value.internals().map(({ id }) => id)).toEqual(['a', 'b']);
  });

  it('follow the parent of an internal node', () => {
    const harness = createNodes(nestedNodes());
    const a1 = runInInjectionContext(harness.injector, () => injectInternalNode('a1'));
    expect(a1()?.internals.positionAbsolute).toEqual({ x: 130, y: 130 });
    harness.state.updateNode('group', { position: { x: 0, y: 0 } });
    expect(a1()?.internals.positionAbsolute).toEqual({ x: 30, y: 30 });
    expect(runInInjectionContext(harness.injector, () => injectNode('x'))()).toBeUndefined();
  });

  it('know when the nodes are measured, with and without the hidden ones (US-101-10)', () => {
    const { state, value } = inFlow(() => ({
      visible: injectNodesInitialized(),
      all: injectNodesInitialized({ includeHiddenNodes: true }),
    }));
    const read = () => [value.visible(), value.all()];
    expect(read()).toEqual([false, false]);
    state.setMeasurements([{ id: 'a', dimensions: { width: 7, height: 7 } }]);
    // The size and the handles of `b` are in the data.
    expect(read()).toEqual([true, true]);
    state.addNodes({ id: 'c', position: { x: 0, y: 0 }, data: {}, hidden: true });
    expect(read()).toEqual([true, false]);
  });

  it('work in a component beside the flow', async () => {
    let state: NodesState | undefined;
    @Component({ selector: 'app-panel', template: '{{ nodes().length }} {{ data()?.id }} {{ internal()?.id }}' })
    class Panel {
      constructor() {
        state = inject(NodesState);
      }
      protected readonly nodes = injectNodes();
      protected readonly data = injectNodesData('a');
      protected readonly internal = injectInternalNode('b');
    }
    @Component({
      selector: 'app-page',
      imports: [FlowProvider, Panel, WlFlow],
      template: '<wl-flow-provider [initialNodes]="nodes"><div wlFlow></div><app-panel /></wl-flow-provider>',
    })
    class Page {
      readonly nodes = nestedNodes();
    }
    const { element, fixture } = await render(Page, [
      { provide: FLOW_OVERRIDES, useValue: [provideFake(FlowMeasurer, { observeContainer: () => () => undefined })] },
    ]);
    expect(element('app-panel').textContent).toBe('5 a b');
    state?.setNodes([testNode('b', 0, 0)]);
    await fixture.whenStable();
    expect(element('app-panel').textContent.trim()).toBe('1  b');
  });
});
