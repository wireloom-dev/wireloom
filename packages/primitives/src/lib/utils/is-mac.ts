import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';

/** Whether `Mod` is the command key, by the test of upstream's `isMacOs`. Always `false` on the server. */
export function injectIsMac(): boolean {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return false;
  return inject(DOCUMENT).defaultView?.navigator.userAgent.includes('Mac') ?? false;
}
