import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { onServer } from './is-browser';

/** Whether `Mod` is the command key, by the test of upstream's `isMacOs`. Always `false` on the server. */
export function injectIsMac(): boolean {
  let view = inject(DOCUMENT).defaultView;
  onServer(() => {
    view = null;
  });
  return view?.navigator.userAgent.includes('Mac') ?? false;
}
