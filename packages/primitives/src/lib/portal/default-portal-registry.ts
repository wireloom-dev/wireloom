import { signal, type Signal } from '@angular/core';
import { PortalRegistry, type PortalEntry } from '../contracts';
import type { Unregister } from '../types';
import { noop } from '../utils/noop';

const empty = signal<readonly PortalEntry[]>([]).asReadonly();

/** Stub of WP-121: no layer has anything. */
export class DefaultPortalRegistry extends PortalRegistry {
  override entries(): Signal<readonly PortalEntry[]> {
    return empty;
  }
  override add(): Unregister {
    return noop;
  }
}
