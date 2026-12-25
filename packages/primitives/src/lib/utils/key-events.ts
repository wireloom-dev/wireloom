import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import type { Unregister } from '../types';
import { onServer } from './is-browser';
import { listen } from './listen';
import { noop } from './noop';

/** Hears a key press or release, or `null` when the keys that are held have to be forgotten. */
export type KeyEventHandler = (event: KeyboardEvent | null) => void;

interface Keys {
  readonly handlers: Set<KeyEventHandler>;
  /** Lets the modifiers come up that are not down any more. */
  readonly compare: (event: MouseEvent | KeyboardEvent) => void;
  readonly stop: Unregister;
}

/**
 * The only place that listens to keys, for all flows of a page and for `injectKeyPress()` without a
 * flow. There is one set of listeners per target, however many flows use it. `InputPipeline.onKey`
 * makes samples of these events and applies the key scope of the flow.
 *
 * Held keys are forgotten when the window loses the focus or a context menu opens, because the
 * release is not heard then. A modifier that was released unheard, for example behind a tool of the
 * system that takes a picture of the screen, comes up with the next key, or with a press of the mouse
 * or a turn of the wheel in a flow: each of them says which modifiers are down.
 */
@Injectable({ providedIn: 'root' })
export class KeyEvents {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly targets = new Map<EventTarget, Keys>();

  constructor() {
    onServer(() => {
      this.listen = () => noop;
    });
  }

  /**
   * Hears the keys of a target. Does nothing on the server.
   *
   * @param target - the document, or what `injectKeyPress()` was given
   * @param handler - called in the handler of the native event
   * @returns ends it; the listeners go with the last handler of the target
   */
  listen(target: EventTarget, handler: KeyEventHandler): Unregister {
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

  /**
   * Compares the modifiers that are held with the ones an event of the mouse has. The pipeline calls it before
   * it looks at the event, which a key that is not down any more would mislead.
   */
  compare(event: MouseEvent): void {
    for (const { compare } of this.targets.values()) compare(event);
  }

  private start(target: EventTarget): Keys {
    const handlers = new Set<KeyEventHandler>();
    /** The modifiers that are down, by code. */
    const held = new Map<string, string>();
    const tell: KeyEventHandler = (event) => {
      if (event) held.delete(event.code);
      else held.clear();
      for (const handler of handlers) handler(event);
    };
    const compare: Keys['compare'] = (event) => {
      for (const [code, key] of held) {
        if (!event.getModifierState(key)) tell(new KeyboardEvent('keyup', { key, code }));
      }
    };
    const hear = (native: Event): void => {
      const event = native as KeyboardEvent;
      const { type, key, code } = event;
      held.delete(code);
      compare(event);
      tell(event);
      if (type === 'keydown' && event.getModifierState(key)) held.set(code, key);
    };
    const reset = (): void => {
      tell(null);
    };
    const { window } = this;
    const stops = [
      listen(target, 'keydown', hear),
      listen(target, 'keyup', hear),
      ...(window ? [listen(window, 'blur', reset), listen(window, 'contextmenu', reset)] : []),
    ];
    const entry: Keys = {
      handlers,
      compare,
      stop: () => {
        for (const stop of stops) stop();
      },
    };
    this.targets.set(target, entry);
    return entry;
  }
}
