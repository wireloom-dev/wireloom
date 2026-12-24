import type { Provider } from '@angular/core';
import { FlowTransactions } from '../../contracts';
import { DefaultFlowTransactions } from './default-flow-transactions';

/** The write path, for the scope of a flow. */
export function provideTransactions(): Provider[] {
  return [{ provide: FlowTransactions, useClass: DefaultFlowTransactions }];
}
