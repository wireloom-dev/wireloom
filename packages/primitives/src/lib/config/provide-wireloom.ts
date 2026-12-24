import type { Provider } from '@angular/core';
import type { WireloomFeature } from './feature';

/**
 * Configures the flows of an application, a route or a component. A nearer level adds to the ones
 * above it, or overrides them key by key.
 *
 * @param features - what to configure
 *
 * @example
 * ```ts
 * provideWireloom(withDefaults({ minZoom: 0.2 }), withKeymap({ 'Mod+a': 'selection.selectAll' }));
 * ```
 */
export function provideWireloom(...features: readonly WireloomFeature[]): Provider[] {
  return features.flatMap((feature) => feature.providers);
}
