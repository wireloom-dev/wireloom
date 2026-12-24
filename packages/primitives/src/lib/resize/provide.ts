import type { Provider } from '@angular/core';
import { FLOW_GESTURES } from '../tokens';
import { provideBuiltIn } from '../utils/extensions';
import { Resize } from './resize';

/** The gesture `resize`, for the scope of a flow. */
export function provideResize(): Provider[] {
  return provideBuiltIn(FLOW_GESTURES, () => Resize);
}
