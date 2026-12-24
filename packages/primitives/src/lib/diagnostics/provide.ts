import type { Provider } from '@angular/core';
import { FlowDiagnostics } from '../contracts';
import { FLOW_BEHAVIORS } from '../tokens';
import { provideBuiltIn } from '../utils/extensions';
import { DefaultFlowDiagnostics } from './default-flow-diagnostics';
import { startDiagnostics } from './start-diagnostics';

/** Errors and checks, for the scope of a flow. */
export function provideDiagnostics(): Provider[] {
  return [
    { provide: FlowDiagnostics, useClass: DefaultFlowDiagnostics },
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startDiagnostics),
  ];
}
