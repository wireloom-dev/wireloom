import type { Provider } from '@angular/core';

/** One feature for `provideWireloom()`, made by a `with…()` function. */
export interface WireloomFeature {
  /** The providers of the feature. */
  readonly providers: Provider[];
}
