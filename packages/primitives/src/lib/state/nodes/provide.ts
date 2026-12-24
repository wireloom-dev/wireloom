import type { Provider } from '@angular/core';
import { NodesState } from '../../contracts';
import { CHANGE_INTERCEPTORS, FLOW_BEHAVIORS } from '../../tokens';
import { provideBuiltIn } from '../../utils/extensions';
import { DefaultNodesState } from './default-nodes-state';
import { expandMeasuredParents } from './expand-parents';
import { startNodes } from './start-nodes';

/** The nodes, for the scope of a flow. */
export function provideNodes(): Provider[] {
  return [
    { provide: NodesState, useClass: DefaultNodesState },
    ...provideBuiltIn(CHANGE_INTERCEPTORS, () => expandMeasuredParents),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startNodes),
  ];
}
