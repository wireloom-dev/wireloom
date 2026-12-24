import { untracked } from '@angular/core';
import type { Unregister } from '../types';

const textTags: ReadonlySet<string> = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

/** The areas that keep their keys, of every flow on the page: a flow hears keys pressed in another one. */
const keyBoundaries = new WeakMap<EventTarget, Set<() => boolean>>();

/** Whether a step of an event path is an element. `nodeType` and not `instanceof`: one of an iframe counts too. */
export const isElement = (step: EventTarget): step is Element => (step as Partial<Node>).nodeType === 1;

/** Whether an element takes text, by the rule of upstream's `isInputDOMNode`. */
export function takesText(element: Element): boolean {
  if (textTags.has(element.tagName)) return true;
  const editable = element.getAttribute('contenteditable');
  return editable !== null && editable !== 'false';
}

/**
 * Makes an element an area that keeps its keys, for every flow.
 *
 * @param element - the element
 * @param enabled - whether it does so now
 */
export function addKeyBoundary(element: Element, enabled: () => boolean): Unregister {
  // A function of its own, so a registration only ends itself.
  const isEnabled = (): boolean => enabled();
  const boundaries = keyBoundaries.get(element) ?? new Set();
  keyBoundaries.set(element, boundaries.add(isEnabled));
  return () => boundaries.delete(isEnabled);
}

const keepsKeys = (element: Element): boolean =>
  untracked(() => [...(keyBoundaries.get(element) ?? [])].some((isEnabled) => isEnabled()));

/**
 * Whether a key press belongs to a text field or to an area that keeps its keys. It looks beyond
 * the flow, because keys are heard from the whole document.
 *
 * @param path - the composed path of the key event
 * @param noKeyClass - the option of this name
 */
export function isTyping(path: readonly EventTarget[], noKeyClass: string): boolean {
  const elements = path.filter(isElement);
  return (
    (elements[0] !== undefined && takesText(elements[0])) ||
    elements.some((element) => element.classList.contains(noKeyClass) || keepsKeys(element))
  );
}
