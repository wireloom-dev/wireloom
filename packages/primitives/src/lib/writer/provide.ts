import type { Provider } from '@angular/core';
import { FlowWriter } from '../contracts';
import { DefaultFlowWriter } from './default-flow-writer';

/** The one writer of the elements, for the scope of a flow. */
export function provideWriter(): Provider[] {
  return [{ provide: FlowWriter, useClass: DefaultFlowWriter }];
}
