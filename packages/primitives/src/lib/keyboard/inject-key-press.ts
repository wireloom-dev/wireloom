import { DOCUMENT } from '@angular/common';
import { DestroyRef, assertInInjectionContext, computed, effect, inject, isSignal, type Signal } from '@angular/core';
import { parseKeyCode, type KeyCode } from '@wireloom/kernel';
import { FlowOptions } from '../contracts';
import type { MaybeSignal, Unregister } from '../types';
import { readMaybeSignal } from '../utils/coerce';
import { isTyping } from '../utils/is-typing';
import { KeyEvents } from '../utils/key-events';
import { sameKeyCode } from './chords';
import { KeyPress } from './key-press';
import { injectIsMac } from '../utils/is-mac';
import { isForControl } from './platform';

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
 * A key code is one key, a combination such as `Mod+s`, or a list of alternatives. A key is named by
 * what it types (`a`, `Enter`) or by its place on the keyboard (`KeyA`, `Space`). No other key may
 * be held when the last one goes down. Keys typed in a text field do not count, and all are
 * forgotten when the window loses the focus or a context menu opens.
 *
 * It hears the whole document, whatever `keyScope` says. An action belongs in a command instead,
 * bound with `withKeymap()`.
 *
 * @param keyCode - a key, a chord like `Mod+s`, or alternatives; a signal when it can change
 * @param options - where to listen
 * @returns a signal; always `false` on the server
 *
 * @example
 * ```ts
 * readonly spaceHeld = injectKeyPress('Space');
 * readonly saving = injectKeyPress(['Mod+s', 'F2']);
 * ```
 */
export function injectKeyPress(keyCode: MaybeSignal<KeyCode | null>, options: KeyPressOptions = {}): Signal<boolean> {
  assertInInjectionContext(injectKeyPress);
  const { target, actInsideInputWithModifier = true, preventDefault = true } = options;
  const isMac = injectIsMac();
  const events = inject(KeyEvents);
  const document = inject(DOCUMENT);
  const noKeyClass = inject(FlowOptions, { optional: true })?.get('noKeyClass');

  const press = new KeyPress(
    computed(() => parseKeyCode(readMaybeSignal(keyCode), isMac), { equal: sameKeyCode }),
    actInsideInputWithModifier,
  );
  const listen = (to: EventTarget | null | undefined): Unregister =>
    events.listen(to ?? document, (event) => {
      if (!event) {
        press.reset();
        return;
      }
      const modified = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
      const complete = press.hear({
        key: event.key,
        code: event.code,
        down: event.type === 'keydown',
        modified,
        inInput: isTyping(event.composedPath(), noKeyClass?.() ?? 'nokey'),
      });
      if (complete && preventDefault && (modified || !isForControl(event))) event.preventDefault();
    });

  if (isSignal(target)) {
    effect((onCleanup) => {
      const stop = listen(target());
      onCleanup(() => {
        stop();
        press.reset();
      });
    });
  } else {
    inject(DestroyRef).onDestroy(listen(target));
  }
  return press.held;
}
