// What the stubs of WP-101 promise until it replaces them. WP-101 deletes this file.
import { runInInjectionContext, signal } from '@angular/core';
import { NodesState } from '../../contracts';
import { FakeNodesState, createFlowInjector, expectNotImplemented, testNode } from '../../testing-internal';
import {
  injectInternalNode,
  injectInternalNodes,
  injectNode,
  injectNodes,
  injectNodesData,
  injectNodesInitialized,
} from './index';

const node = testNode('a', 0, 0);

describe('stubs of the nodes', () => {
  it('has no nodes and refuses writes', () => {
    const nodes = createFlowInjector().get(NodesState);
    expect(nodes.ids()).toEqual([]);
    expect(nodes.nodesInitialized()).toBe(false);
    for (const read of [
      nodes.node('a'),
      nodes.geometry('a'),
      nodes.handles('a'),
      nodes.measured('a'),
      nodes.internalNode('a'),
    ])
      expect(read).toBeUndefined();
    expect([nodes.children('a'), nodes.list(), nodes.takeChangedIds(), [...nodes.lookup()]]).toEqual([[], [], [], []]);
    nodes.connectArray({ value: signal([node]), initial: signal(undefined), write: () => undefined }).sync();
    nodes.attach({ read: signal(node), write: () => undefined })();
    expectNotImplemented('WP-101', [
      () => {
        nodes.setNodes([]);
      },
      () => {
        nodes.addNodes(node);
      },
      () => {
        nodes.updateNode('a', {});
      },
      () => {
        nodes.updateNodeData('a', {});
      },
      () => {
        nodes.changeParent('a', null);
      },
      () => nodes.getNodesBounds([]),
      () => {
        nodes.apply([]);
      },
      () => {
        nodes.setMeasurements([]);
      },
    ]);
  });
});

describe('inject functions of the nodes', () => {
  const inFlow = <T>(fn: () => T): { nodes: NodesState; value: T } => {
    const injector = createFlowInjector({ provide: NodesState, useClass: FakeNodesState });
    const nodes = injector.get(NodesState);
    nodes.setNodes([node, testNode('b', 5, 5, { hidden: true, type: 'task' })]);
    return { nodes, value: runInInjectionContext(injector, fn) };
  };

  it('reads nodes by id', () => {
    const { nodes, value } = inFlow(() => ({
      all: injectNodes(),
      one: injectNode('a'),
      none: injectNode('x'),
      internal: injectInternalNode(signal('b')),
      internals: injectInternalNodes(),
      ready: injectNodesInitialized(),
      allReady: injectNodesInitialized({ includeHiddenNodes: true }),
    }));
    expect(value.all()).toHaveLength(2);
    expect(value.one()).toBe(node);
    expect(value.none()).toBeUndefined();
    expect(value.internal()?.internals.positionAbsolute).toEqual({ x: 5, y: 5 });
    expect(value.internals()).toHaveLength(2);
    expect([value.ready(), value.allReady()]).toEqual([true, true]);
    nodes.updateNode('b', { width: undefined } as object);
    expect([value.ready(), value.allReady()]).toEqual([true, false]);
  });

  it('keeps the data of a node while it moves', () => {
    const ids = signal<readonly string[]>(['a', 'x', 'b']);
    const { nodes, value } = inFlow(() => ({ one: injectNodesData('a'), many: injectNodesData(ids) }));
    const [one, many] = [value.one(), value.many()];
    expect(many.map((view) => [view.id, view.type])).toEqual([
      ['a', undefined],
      ['b', 'task'],
    ]);
    nodes.updateNode('a', { position: { x: 1, y: 1 } });
    expect(value.one()).toBe(one);
    expect(value.many()).toBe(many);
    nodes.updateNodeData('a', { label: 'new' });
    expect(value.one()?.data).toEqual({ label: 'new' });
    expect(value.many()[1]).toBe(many[1]);
    ids.set(['b']);
    expect(value.many()).toEqual([many[1]]);
  });
});
