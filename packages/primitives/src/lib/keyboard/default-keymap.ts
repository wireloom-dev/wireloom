import { signal, type Signal } from '@angular/core';
import { Keymap } from '../contracts';
import type { KeyBinding, Unregister } from '../types';
import { noop } from '../utils/noop';

const released = signal(false).asReadonly();

/** Stub of WP-107: no key is bound or held. */
export class DefaultKeymap extends Keymap {
  override readonly bindings = signal<readonly KeyBinding[]>([]).asReadonly();

  override isActive(): Signal<boolean> {
    return released;
  }
  override isPressed(): Signal<boolean> {
    return released;
  }
  override bind(): Unregister {
    return noop;
  }
}
