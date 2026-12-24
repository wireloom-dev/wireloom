import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';

/** Whether `Mod` is the command key, by the test of upstream's `isMacOs`. Always `false` on the server. */
export function injectIsMac(): boolean {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return false;
  return inject(DOCUMENT).defaultView?.navigator.userAgent.includes('Mac') ?? false;
}

/**
 * Whether a key does something to the element with the focus that must go on working: Enter and
 * Space press a button and follow a link.
 *
 * @param event - the key event
 */
export function isForControl(event: KeyboardEvent): boolean {
  const [element] = event.composedPath() as (EventTarget & { readonly nodeName?: string })[];
  return element?.nodeName === 'BUTTON' || element?.nodeName === 'A';
}
