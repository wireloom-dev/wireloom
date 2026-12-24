import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import type { Unregister } from '../types';
import { noop } from './noop';

/** Hears a key press or release, or `null` when the keys that are held have to be forgotten. */
export type KeyEventHandler = (event: KeyboardEvent | null) => void;

/**
 * The only place that listens to keys, for all flows of a page and for `injectKeyPress()` without a
 * flow. There is one set of listeners per target, however many flows use it. `InputPipeline.onKey`
 * makes samples of these events and applies the key scope of the flow.
 *
 * Held keys are forgotten when the window loses the focus or a context menu opens, because the
 * release is not heard then.
 */
@Injectable({ providedIn: 'root' })
export class KeyEvents {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly targets = new Map<EventTarget, { readonly handlers: Set<KeyEventHandler>; stop: Unregister }>();

  /**
   * Hears the keys of a target. Does nothing on the server.
   *
   * @param target - the document, or what `injectKeyPress()` was given
   * @param handler - called in the handler of the native event
   * @returns ends it; the listeners go with the last handler of the target
   */
  listen(target: EventTarget, handler: KeyEventHandler): Unregister {
    if (!this.browser) return noop;
    const entry = this.targets.get(target) ?? this.start(target);
    // A function of its own, so the same handler can be added twice.
    const own: KeyEventHandler = (event) => {
      handler(event);
    };
    entry.handlers.add(own);
    return () => {
      if (!entry.handlers.delete(own) || entry.handlers.size > 0) return;
      entry.stop();
      this.targets.delete(target);
    };
  }

  private start(target: EventTarget): { readonly handlers: Set<KeyEventHandler>; stop: Unregister } {
    const handlers = new Set<KeyEventHandler>();
    const key = (event: Event): void => {
      for (const handler of handlers) handler(event as KeyboardEvent);
    };
    const reset = (): void => {
      for (const handler of handlers) handler(null);
    };
    target.addEventListener('keydown', key);
    target.addEventListener('keyup', key);
    this.window?.addEventListener('blur', reset);
    this.window?.addEventListener('contextmenu', reset);
    const entry = {
      handlers,
      stop: () => {
        target.removeEventListener('keydown', key);
        target.removeEventListener('keyup', key);
        this.window?.removeEventListener('blur', reset);
        this.window?.removeEventListener('contextmenu', reset);
      },
    };
    this.targets.set(target, entry);
    return entry;
  }
}
