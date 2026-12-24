import { DestroyRef, inject, type ProviderToken } from '@angular/core';

/**
 * Lets a service of the library forget a flow when it ends. The service may go on in a provider, and the
 * next flow in it finds nothing of this one. Another implementation of the contract does this itself.
 *
 * @param contract - the service
 * @param type - the class of the library that implements it
 */
export function resetWithFlow(contract: ProviderToken<unknown>, type: abstract new () => { reset(): void }): void {
  const service = inject(contract);
  inject(DestroyRef).onDestroy(() => {
    if (service instanceof type) service.reset();
  });
}
