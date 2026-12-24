import { ElementRegistry } from '../contracts';
import type { FlowTarget, Unregister } from '../types';
import { noop } from '../utils/noop';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-104. The only file that may read classes and selectors (tools/lint/config.mjs). */
export class DefaultElementRegistry extends ElementRegistry {
  override register(): Unregister {
    return noop;
  }
  override registerBoundary(): Unregister {
    return noop;
  }
  override resolve(): FlowTarget {
    return notImplemented('WP-104');
  }
  override elementOf(): Element | null {
    return null;
  }
}
