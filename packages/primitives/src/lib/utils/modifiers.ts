import type { ModifierKeys } from '@wireloom/kernel';

/** The modifier keys that are held during an event of the browser. */
export const modifiersOf = (event: MouseEvent | KeyboardEvent): ModifierKeys => ({
  shift: event.shiftKey,
  control: event.ctrlKey,
  alt: event.altKey,
  meta: event.metaKey,
});
