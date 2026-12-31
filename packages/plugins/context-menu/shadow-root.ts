/*
 * What a page tells of the focus and of an event stops at a shadow root: it names the element the root belongs to.
 */

/**
 * The element with the focus: the one in the same shadow root as an element, or else the one the page tells of.
 *
 * @param near - an element of the flow
 * @param page - the document
 */
export function focusedElement(near: Element | null | undefined, page: Document): Element | null {
  const root = near?.getRootNode() as Partial<DocumentOrShadowRoot> | undefined;
  return root?.activeElement ?? page.activeElement;
}

/** The element an event was sent to, also when it is heard outside of the shadow root of that element. */
export function targetOf(event: Event): EventTarget | null {
  // An event that Angular repeats after the hydration has no path.
  return event.composedPath()[0] ?? event.target;
}

/** Whether an event was sent to an element or into it, also through the shadow root of something in it. */
export function isInside(event: Event, element: Element): boolean {
  const path = event.composedPath();
  return path.length > 0 ? path.includes(element) : element.contains(event.target as Node | null);
}
