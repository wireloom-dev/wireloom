import type { Rect } from '@wireloom/kernel';
import { FlowMeasurer } from '../contracts';
import type { Unregister } from '../types';
import { noop } from '../utils/noop';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-105: observes nothing. */
export class DefaultFlowMeasurer extends FlowMeasurer {
  override observeNode(): Unregister {
    return noop;
  }
  override observeContainer(): Unregister {
    return noop;
  }
  override request(): void {
    notImplemented('WP-105');
  }
  override flush(): void {
    notImplemented('WP-105');
  }
  override containerRect(): Rect | null {
    return null;
  }
}
