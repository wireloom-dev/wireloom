import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';

/** The test of the keymap, by the user agent as upstream. See the interface change request WP-103-is-mac. */
export function injectIsMac(): boolean {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return false;
  return inject(DOCUMENT).defaultView?.navigator.userAgent.includes('Mac') ?? false;
}
