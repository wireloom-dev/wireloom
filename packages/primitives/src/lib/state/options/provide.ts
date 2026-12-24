import type { Provider } from '@angular/core';
import { FlowOptions } from '../../contracts';
import { DefaultFlowOptions } from './default-flow-options';

/** The options, for the scope of a flow. */
export function provideOptions(): Provider[] {
  return [{ provide: FlowOptions, useClass: DefaultFlowOptions }];
}
