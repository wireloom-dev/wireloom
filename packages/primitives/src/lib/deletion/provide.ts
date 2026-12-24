import type { Provider } from '@angular/core';
import { FlowDeletion } from '../contracts';
import { DefaultFlowDeletion } from './default-flow-deletion';

/** Deletion and the command `selection.delete`, for the scope of a flow. */
export function provideDeletion(): Provider[] {
  return [{ provide: FlowDeletion, useClass: DefaultFlowDeletion }];
}
