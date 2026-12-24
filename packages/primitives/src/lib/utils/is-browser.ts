import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';

declare const ngDevMode: unknown;

/*
 * The Angular CLI replaces `ngServerMode` by `false` in a bundle for browsers, as it does for Angular itself, so
 * what is behind it is not shipped. Only that `false` is trusted, and only in a production build: elsewhere the
 * flag is `true`, not set yet (a server sets it while it starts), unknown to the build tool, or `false` in a unit
 * test that renders on a server. Then the platform decides.
 */

/** Whether this runs in a browser and not on a server. Needs an injection context. */
export function injectIsBrowser(): boolean {
  return (!ngDevMode && typeof ngServerMode !== 'undefined' && !ngServerMode) || isPlatformBrowser(inject(PLATFORM_ID));
}

/**
 * Does something on the server only, at once and in the injection context of the caller. In a bundle for browsers
 * this function is empty, so the bundler removes the call with its argument. Write the work as a function in
 * place: what it only refers to by name is still shipped.
 */
export function onServer(work: () => void): void {
  if ((ngDevMode || typeof ngServerMode === 'undefined' || ngServerMode) && !isPlatformBrowser(inject(PLATFORM_ID))) {
    work();
  }
}
