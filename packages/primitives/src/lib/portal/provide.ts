import type { Provider } from '@angular/core';
import { PortalRegistry } from '../contracts';
import { DefaultPortalRegistry } from './default-portal-registry';

/** The portals, for the scope of a flow. */
export function providePortals(): Provider[] {
  return [{ provide: PortalRegistry, useClass: DefaultPortalRegistry }];
}
