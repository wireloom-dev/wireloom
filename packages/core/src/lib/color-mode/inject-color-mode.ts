import { computed, inject, type Signal } from '@angular/core';
import { FlowOptions } from '@wireloom/primitives';

/**
 * The class for the colours of a flow, or none when it follows the page. Stub of WP-180: `system`
 * is not resolved yet.
 */
export function injectColorModeClass(): Signal<string> {
  const mode = inject(FlowOptions).get('forceColorMode');
  return computed(() => mode() ?? '');
}
