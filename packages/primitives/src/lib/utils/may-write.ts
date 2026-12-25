import { assertNotInReactiveContext } from '@angular/core';

/**
 * Whether signals may be written here: not in a `computed`, a template or an effect.
 *
 * @param asker - who asks, for Angular
 */
export function mayWrite(asker: Parameters<typeof assertNotInReactiveContext>[0]): boolean {
  try {
    assertNotInReactiveContext(asker);
    return true;
  } catch {
    return false;
  }
}
