import type { Signal } from '@angular/core';
import type { KeyCode } from '@wireloom/kernel';
import type { MaybeSignal } from '../types';
import { notImplemented } from '../utils/not-implemented';

/** Options of {@link injectKeyPress}. */
export interface KeyPressOptions {
  /** Where key presses are heard. The document by default. Works without a flow around it. */
  readonly target?: MaybeSignal<Window | Document | HTMLElement | ShadowRoot | null | undefined>;
  /** Whether a chord with a modifier also counts in a text field. `true` by default. */
  readonly actInsideInputWithModifier?: boolean;
  /** Prevents what the browser would do. `true` by default. */
  readonly preventDefault?: boolean;
}

/**
 * Whether a key is held.
 *
 * @param keyCode - a key, a chord like `Mod+s`, or alternatives; a signal when it can change
 * @param options - where to listen
 */
export function injectKeyPress(keyCode: MaybeSignal<KeyCode | null>, options: KeyPressOptions = {}): Signal<boolean> {
  // Listen with `KeyEvents` of utils/, which needs no flow.
  return notImplemented('WP-107', keyCode, options);
}
