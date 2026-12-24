import type { Provider } from '@angular/core';
import { HandleRegistry } from '../contracts';
import { DefaultHandleRegistry } from './default-handle-registry';

/** The handles, for the scope of a flow. */
export function provideHandles(): Provider[] {
  return [{ provide: HandleRegistry, useClass: DefaultHandleRegistry }];
}
