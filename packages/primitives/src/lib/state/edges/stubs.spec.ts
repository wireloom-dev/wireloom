// What the stubs of WP-102 promise until it replaces them. WP-102 deletes this file.
import { runInInjectionContext, signal } from '@angular/core';
import { EdgesState } from '../../contracts';
import { FakeEdgesState, createFlowInjector, expectNotImplemented } from '../../testing-internal';
import { injectEdge, injectEdges, injectEdgesData, injectNodeConnections } from './index';

const edge = { id: 'e', source: 'a', target: 'b' };

describe('stubs of the edges', () => {
  it('has no edges and refuses writes', () => {
    const edges = createFlowInjector().get(EdgesState);
    expect([edges.ids(), edges.list(), edges.markers(), edges.takeChangedIds()]).toEqual([[], [], [], []]);
    expect([edges.edge('e'), edges.endpoints('e')]).toEqual([undefined, undefined]);
    expect(edges.zIndex('e')).toBe(0);
    expect(edges.connections({ nodeId: 'a' })).toEqual([]);
    edges.connectArray({ value: signal([edge]), initial: signal(undefined), write: () => undefined }).destroy();
    edges.attach({ read: signal(edge), write: () => undefined })();
    expectNotImplemented('WP-102', [
      () => {
        edges.setEdges([]);
      },
      () => {
        edges.addEdges(edge);
      },
      () => {
        edges.updateEdge('e', {});
      },
      () => {
        edges.updateEdgeData('e', {});
      },
      () => {
        edges.apply([]);
      },
      () => injectEdgesData('e'),
      () => injectNodeConnections(),
    ]);
  });

  it('reads edges by id', () => {
    const injector = createFlowInjector({ provide: EdgesState, useClass: FakeEdgesState });
    injector.get(EdgesState).setEdges([edge]);
    const [all, one] = runInInjectionContext(injector, () => [injectEdges(), injectEdge(signal('e'))] as const);
    expect(all()).toEqual([edge]);
    expect(one()).toBe(edge);
  });
});
