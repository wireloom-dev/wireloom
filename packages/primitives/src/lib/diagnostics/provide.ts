import type { Provider } from '@angular/core';
import { FlowDiagnostics } from '../contracts';
import { DefaultFlowDiagnostics } from './default-flow-diagnostics';

/** Errors and checks, for the scope of a flow. */
export function provideDiagnostics(): Provider[] {
  return [{ provide: FlowDiagnostics, useClass: DefaultFlowDiagnostics }];
}
