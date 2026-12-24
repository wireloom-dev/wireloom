import { DestroyRef, ElementRef, inject } from '@angular/core';
import type { PanelPosition } from '@wireloom/kernel';
import { ElementRegistry } from '@wireloom/primitives';

/** The class of each side a panel touches, as upstream writes them. */
export function sidesOf(position: PanelPosition): string {
  return position.split('-').join(' ');
}

/**
 * Makes the element of the calling component a panel for the input of the flow: a press or a wheel
 * over it does not move the canvas, and a click on it is not a click on the pane. Without this a
 * panel in a layer of the viewport would be taken for the pane behind it.
 */
export function registerPanel(): void {
  const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
  // A panel beside the flow, or on a page without one, is only an element with classes.
  const registry = inject(ElementRegistry, { optional: true });
  if (registry) inject(DestroyRef).onDestroy(registry.register(element, { kind: 'panel' }));
}
