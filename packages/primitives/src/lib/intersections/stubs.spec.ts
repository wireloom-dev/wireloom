// What the stubs of WP-160 promise until it replaces them. WP-160 deletes this file.
import { NodeIntersections } from '../contracts';
import { createFlowInjector, expectNotImplemented } from '../testing-internal';

describe('stubs of the intersections', () => {
  it('finds nothing yet', () => {
    const intersections = createFlowInjector().get(NodeIntersections);
    expectNotImplemented('WP-160', [
      () => intersections.getIntersectingNodes({ id: 'a' }),
      () => intersections.isNodeIntersecting({ id: 'a' }, { x: 0, y: 0, width: 1, height: 1 }),
    ]);
  });
});
