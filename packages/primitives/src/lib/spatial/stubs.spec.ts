// What the stubs of WP-106 promise until it replaces them. WP-106 deletes this file.
import { NodesState, SpatialService } from '../contracts';
import { FakeNodesState, createFlowInjector, expectNotImplemented, gridNodes } from '../testing-internal';

const area = { x: 0, y: 0, width: 1, height: 1 };

describe('stubs of the spatial service', () => {
  it('finds everything visible and answers no question', () => {
    const injector = createFlowInjector({ provide: NodesState, useClass: FakeNodesState });
    injector.get(NodesState).setNodes(gridNodes(2));
    const spatial = injector.get(SpatialService);
    expect(spatial.visibleNodeIds()).toEqual(['n0', 'n1']);
    expect(spatial.visibleEdgeIds()).toEqual([]);
    expectNotImplemented('WP-106', [
      () => spatial.nodeIndex,
      () => spatial.nodesIn(area),
      () => spatial.nodesAt(area),
      () => spatial.handlesNear(area, 1),
      () => spatial.edgesAt(area, 1),
      () => spatial.edgesIn(area),
    ]);
  });
});
