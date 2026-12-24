import { HandleRegistry } from '../contracts';
import type { HandleDescriptor, Unregister } from '../types';
import { noop } from '../utils/noop';

/** Stub of WP-125: no handle is known. */
export class DefaultHandleRegistry extends HandleRegistry {
  override register(): Unregister {
    return noop;
  }
  override handle(): HandleDescriptor | undefined {
    return undefined;
  }
  override handlesOf(): readonly HandleDescriptor[] {
    return [];
  }
}
