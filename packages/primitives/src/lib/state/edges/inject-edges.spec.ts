import { Component, Injector, computed, inject, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, NodeConnection } from '@wireloom/kernel';
import { EdgesState, NodesState } from '../../contracts';
import { FakeNodesState, createFlowInjector, gridNodes, render } from '../../testing-internal';
import { NODE_ID } from '../../tokens';
import { noop } from '../../utils/noop';
import { injectEdge, injectEdges, injectEdgesData, injectNodeConnections } from './index';

const edge = (id: string, source: string, target: string, fields: Partial<Edge> = {}): Edge => ({
  id,
  source,
  target,
  ...fields,
});

/** The edges of a flow, and a way to call an inject function in it. */
function setup(edges: Edge[] = [edge('ab', 'a', 'b', { data: { n: 1 } }), edge('bc', 'b', 'c')]) {
  const injector = createFlowInjector({ provide: NodesState, useClass: FakeNodesState });
  injector.get(NodesState).setNodes(gridNodes(1));
  const state = injector.get(EdgesState);
  state.connectArray({ value: signal(undefined), initial: signal(edges), write: noop }).sync();
  const inFlow = <Value>(fn: () => Value, nodeId?: string | null): Value => {
    const providers =
      nodeId === undefined ? [] : [{ provide: NODE_ID, useValue: nodeId === null ? null : signal(nodeId) }];
    const inside = Injector.create({ parent: injector, providers });
    let value: Value | undefined;
    class Caller {
      readonly value = (value = fn());
    }
    Injector.create({ parent: inside, providers: [{ provide: Caller, useFactory: () => new Caller() }] }).get(Caller);
    return value as Value;
  };
  return { state, inFlow };
}

/** Whether a signal gives another value after something is done. */
function changes(value: Signal<unknown>, act: () => void): boolean {
  const before = value();
  act();
  return value() !== before;
}

describe('injectEdge and injectEdges', () => {
  it('follow one edge, another one, or all', () => {
    const { state, inFlow } = setup();
    const id = signal('ab');
    const one = inFlow(() => injectEdge(id));
    const all = inFlow(() => injectEdges());
    expect(all().map((item) => item.id)).toEqual(['ab', 'bc']);
    expect(
      changes(one, () => {
        state.updateEdge('bc', { label: 'x' });
      }),
    ).toBe(false);
    expect(
      changes(one, () => {
        state.updateEdge('ab', { label: 'x' });
      }),
    ).toBe(true);
    id.set('bc');
    expect(one()?.source).toBe('b');
    // A copy: what the reader does to it is nobody else's business.
    all().length = 0;
    expect(state.list()).toHaveLength(2);
  });
});

describe('injectEdgesData', () => {
  it('gives the data of one edge or of several, and leaves out what is not there', () => {
    const { inFlow } = setup();
    expect(inFlow(() => injectEdgesData('ab'))()).toEqual({ id: 'ab', source: 'a', target: 'b', data: { n: 1 } });
    expect(inFlow(() => injectEdgesData('nobody'))()).toBeUndefined();
    expect(inFlow(() => injectEdgesData(['bc', 'nobody', 'ab']))().map(({ id }) => id)).toEqual(['bc', 'ab']);
  });

  it('changes with the data and the type, not with the selection', () => {
    const { state, inFlow } = setup();
    const several = inFlow(() => injectEdgesData(['ab', 'bc']));
    const one = inFlow(() => injectEdgesData(signal('ab')));
    const both = computed(() => [several(), one()], { equal: (a, b) => a.every((item, i) => item === b[i]) });
    expect(
      changes(both, () => {
        state.updateEdge('ab', { selected: true });
      }),
    ).toBe(false);
    expect(
      changes(both, () => {
        state.updateEdgeData('ab', { n: 2 });
      }),
    ).toBe(true);
    expect(
      changes(one, () => {
        state.updateEdge('ab', { type: 'step' });
      }),
    ).toBe(true);
    expect(one()).toEqual({ id: 'ab', type: 'step', source: 'a', target: 'b', data: { n: 2 } });
  });
});

/** The page of the upstream spec `connection-hooks.spec.ts`: a node that shows its connections. */
describe('injectNodeConnections', () => {
  function connections(options: Parameters<typeof injectNodeConnections>[0] = {}, nodeId?: string) {
    const flow = setup([edge('ab', 'a', 'b')]);
    const heard: string[] = [];
    const tell = (what: string) => (items: NodeConnection[]) => {
      heard.push(`${what}:${items.map(({ edgeId }) => edgeId).join('+')}`);
    };
    const value = flow.inFlow(
      () => injectNodeConnections({ ...options, onConnect: tell('connect'), onDisconnect: tell('disconnect') }),
      nodeId,
    );
    const shown = () => {
      TestBed.tick();
      return value().map(({ edgeId }) => edgeId);
    };
    return { ...flow, heard, value, shown };
  }

  it('shows connections and tells when one is added or removed, also the last one', () => {
    const { state, heard, shown } = connections({ id: 'a', handleType: 'source' });
    expect(shown()).toEqual(['ab']);
    expect(heard).toEqual([]);
    state.addEdges(edge('ac', 'a', 'c'));
    expect(shown()).toEqual(['ab', 'ac']);
    expect(heard).toEqual(['connect:ac']);
    state.setEdges((edges) => edges.filter(({ id }) => id !== 'ab'));
    expect(shown()).toEqual(['ac']);
    expect(heard).toEqual(['connect:ac', 'disconnect:ab']);
    state.setEdges([]);
    expect(shown()).toEqual([]);
    expect(heard).toEqual(['connect:ac', 'disconnect:ab', 'disconnect:ac']);
    state.addEdges(edge('ab', 'a', 'b'));
    expect(shown()).toEqual(['ab']);
    expect(heard.at(-1)).toBe('connect:ab');
  });

  it('may write to the flow from its handlers', () => {
    const { state, inFlow } = setup([]);
    inFlow(() =>
      injectNodeConnections({
        id: 'a',
        onConnect: (added) => {
          state.setEdges((edges) => edges.filter(({ id }) => !added.some(({ edgeId }) => edgeId === id)));
        },
      }),
    );
    TestBed.tick();
    state.addEdges(edge('ab', 'a', 'b'));
    TestBed.tick();
    expect(state.ids()).toEqual([]);
  });

  it('says nothing about edges of other nodes, or about other fields', () => {
    const { state, heard, value } = connections({ id: 'a' });
    expect(
      changes(value, () => {
        state.updateEdge('ab', { selected: true });
        state.addEdges(edge('bc', 'b', 'c'));
      }),
    ).toBe(false);
    TestBed.tick();
    expect(heard).toEqual([]);
  });

  it('uses the node it is called in, and follows signals', () => {
    const { state, inFlow } = setup();
    const handleType = signal<'source' | 'target'>('source');
    const around = inFlow(() => injectNodeConnections({ handleType }), 'b');
    const ids = () => around().map(({ edgeId }) => edgeId);
    expect(ids()).toEqual(['bc']);
    handleType.set('target');
    expect(ids()).toEqual(['ab']);
    state.updateEdge('ab', { targetHandle: 'top' });
    const one = inFlow(() => injectNodeConnections({ id: 'b', handleType: 'target', handleId: 'top' }));
    expect(one()).toHaveLength(1);
  });

  it('needs a node, and a flow inside a node has none', () => {
    const { inFlow } = setup();
    expect(() => inFlow(() => injectNodeConnections())).toThrow('No node ID found');
    expect(() => inFlow(() => injectNodeConnections(), null)).toThrow('No node ID found');
  });

  it('updates a component that shows how many there are', async () => {
    @Component({ selector: 'app-count', template: '{{ inputs().length }}' })
    class Count {
      readonly inputs = injectNodeConnections({ handleType: 'target' });
      readonly state = inject(EdgesState);
    }
    const { fixture, host, component } = await render(Count, [
      { provide: EdgesState, useFactory: () => setup([]).state },
      { provide: NODE_ID, useValue: signal('b') },
    ]);
    expect(host.textContent).toBe('0');
    component.state.addEdges(edge('ab', 'a', 'b'));
    await fixture.whenStable();
    expect(host.textContent).toBe('1');
  });
});
