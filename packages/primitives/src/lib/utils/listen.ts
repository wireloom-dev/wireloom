import type { Unregister } from '../types';

/**
 * Listens to an event of the browser.
 *
 * @param target - what the event is dispatched on, or passes
 * @param type - the name of the event
 * @param handler - hears it
 * @param options - as for `addEventListener()`
 * @returns ends it
 */
export function listen(
  target: EventTarget,
  type: string,
  handler: (event: Event) => void,
  options?: AddEventListenerOptions,
): Unregister {
  target.addEventListener(type, handler, options);
  return () => {
    target.removeEventListener(type, handler, options);
  };
}
