import { DestroyRef, Injector, afterNextRender, inject } from '@angular/core';
import { Keymap } from '../contracts';
import { DefaultKeymap } from './default-keymap';

/** Runs when a flow starts, in its injection context. In the browser it makes the keymap, which nobody else may ask for. */
export function startKeyboard(): void {
  const injector = inject(Injector);
  let keymap: Keymap | undefined;
  afterNextRender(() => {
    keymap = injector.get(Keymap);
  });
  inject(DestroyRef).onDestroy(() => {
    // The next flow under a provider starts without a key.
    if (keymap instanceof DefaultKeymap) keymap.forget();
  });
}
