/**
 * Whether a key does something to the element with the focus that must go on working: Enter and
 * Space press a button and follow a link.
 *
 * @param event - the key event
 */
export function isForControl(event: KeyboardEvent): boolean {
  const [element] = event.composedPath() as (EventTarget & { readonly nodeName?: string })[];
  return element?.nodeName === 'BUTTON' || element?.nodeName === 'A';
}
