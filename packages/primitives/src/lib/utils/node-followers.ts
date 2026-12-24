import type { Signal } from '@angular/core';

/** What has to hear when the element of a node becomes another node, by the signal of its id. */
const followers = new WeakMap<Signal<string>, Set<() => void>>();

/**
 * Makes the id of a node one that {@link followNodeId} can follow.
 *
 * @param id - the input of the element
 * @returns tells everybody that the id is another one
 */
export function announceNodeId(id: Signal<string>): () => void {
  const listeners = new Set<() => void>();
  followers.set(id, listeners);
  return () => {
    for (const listener of listeners) listener();
  };
}

/**
 * Hears of another id from the one effect the node has, because an effect for each handle is half of what a
 * handle costs.
 *
 * @param id - what `NODE_ID` has
 * @param listener - reads the id again
 * @returns ends it; `undefined` for an id that is not the one of an element of the library
 */
export function followNodeId(id: Signal<string>, listener: () => void): (() => void) | undefined {
  const listeners = followers.get(id);
  listeners?.add(listener);
  return listeners && (() => listeners.delete(listener));
}
