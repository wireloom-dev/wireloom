import type { Provider } from '@angular/core';
import { NodesState } from '../../contracts';
import { DefaultNodesState } from './default-nodes-state';

/** The nodes, for the scope of a flow. */
export function provideNodes(): Provider[] {
  return [{ provide: NodesState, useClass: DefaultNodesState }];
}
