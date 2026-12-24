import type { Provider } from '@angular/core';
import { FLOW_BEHAVIORS, FLOW_INSTANCE } from '../tokens';
import { provideBuiltIns } from '../utils/extensions';
import { createInstance } from './create-instance';
import { startInit } from './start-init';

/** The flow instance and the output `(init)`, for the scope of a flow. */
export function provideInstance(): Provider[] {
  return [
    { provide: FLOW_INSTANCE, useFactory: createInstance },
    ...provideBuiltIns(FLOW_BEHAVIORS, startInit),
  ];
}
