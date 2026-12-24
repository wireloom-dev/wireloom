import type { Provider } from '@angular/core';
import { FLOW_INSTANCE } from '../tokens';
import { createInstance } from './create-instance';

/** The flow instance and the output `(init)`, for the scope of a flow. */
export function provideInstance(): Provider[] {
  return [{ provide: FLOW_INSTANCE, useFactory: createInstance }];
}
