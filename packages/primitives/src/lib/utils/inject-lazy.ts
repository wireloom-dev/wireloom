import { Injector, inject, type ProviderToken } from '@angular/core';

/**
 * A service that is looked up when it is first needed. The services of a flow refer to each other
 * in circles (the state writes transactions, transactions apply to the state), so one side of each
 * circle uses this.
 *
 * @param token - the service
 */
export function injectLazy<T>(token: ProviderToken<T>): () => T {
  const injector = inject(Injector);
  return () => injector.get(token);
}
