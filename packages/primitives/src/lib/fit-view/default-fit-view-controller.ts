import { signal } from '@angular/core';
import { FitViewController } from '../contracts';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-160. */
export class DefaultFitViewController extends FitViewController {
  override readonly pending = signal(false).asReadonly();

  override fitView(): Promise<boolean> {
    return notImplemented('WP-160');
  }
}
