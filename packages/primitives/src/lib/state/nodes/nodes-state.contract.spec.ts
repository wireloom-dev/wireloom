import { signal } from '@angular/core';
import { NodesState } from '../../contracts';
import { createFlowInjector, describeNodesState } from '../../testing-internal';

describeNodesState('DefaultNodesState', () => {
  const injector = createFlowInjector();
  // Nodes that are added stay only in a flow with an array.
  injector.get(NodesState).connectArray({ value: signal([]), initial: signal(undefined), write: () => undefined });
  return injector;
});
