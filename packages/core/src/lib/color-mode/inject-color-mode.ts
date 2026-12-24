import { computed, inject, type Signal } from '@angular/core';
import { FlowOptions } from '@wireloom/primitives';

/**
 * The class that forces a flow to light or dark, or none when it follows the page. The rest is in the
 * stylesheets (`color-scheme` and `light-dark()`), so the server HTML is right without a script.
 */
export function injectColorModeClass(): Signal<string> {
  const mode = inject(FlowOptions).get('forceColorMode');
  return computed(() => mode() ?? '');
}
