import type { Signal } from '@angular/core';
import type { KeyCode } from '@wireloom/kernel';
import type { ActivationKey, KeyBinding, Unregister } from '../types';

/**
 * Keys: the bindings of chords to commands, and which keys are held.
 *
 * - **Invariant.** A chord runs at most one command per flow. The options `deleteKeyCode` and the
 *   activation keys are bindings too. Held keys are followed from key presses and releases, and
 *   are forgotten when the window loses the focus or a context menu opens. When a command has run,
 *   the browser does nothing with the key.
 * - **Updates.** Synchronous, in the handler of the key event.
 * - **Server.** No key is held; the bindings can be read.
 */
export abstract class Keymap {
  /** Every binding in force. */
  abstract readonly bindings: Signal<readonly KeyBinding[]>;

  /**
   * Whether the key that changes what a pointer does is held.
   *
   * @param key - which one
   * @returns a signal; the same one for the same key
   */
  abstract isActive(key: ActivationKey): Signal<boolean>;

  /**
   * Whether a key or chord is held, by the rules of upstream's `useKeyPress`.
   *
   * @param keyCode - a key, a chord like `Mod+a`, or alternatives; `null` is never held
   */
  abstract isPressed(keyCode: KeyCode | null): Signal<boolean>;

  /**
   * Adds a binding while the flow runs. `withKeymap()` does it for all flows of an injector.
   *
   * @param binding - the chord and the command
   */
  abstract bind(binding: KeyBinding): Unregister;
}
