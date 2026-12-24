import { inject, type ProviderToken } from '@angular/core';
import { errorMessages } from '@wireloom/kernel';

/**
 * A service of the flow around the caller, for the inject functions of the library.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 */
export function injectInFlow<T>(token: ProviderToken<T>): T {
  const service = inject(token, { optional: true });
  if (!service) throw new Error(errorMessages.error001());
  return service;
}
