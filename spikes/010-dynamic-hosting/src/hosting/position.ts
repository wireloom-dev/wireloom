import { effect, ElementRef, inject, Renderer2 } from '@angular/core';
import type { XY } from './model';

/**
 * Writes the host's transform from an effect. A host binding would read the signal in the
 * surrounding view and refresh that whole view, with every sibling, on each move.
 */
export function positionHost(position: () => XY): void {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const renderer = inject(Renderer2);
  effect(() => {
    const { x, y } = position();
    renderer.setStyle(element, 'transform', `translate(${x}px, ${y}px)`);
  });
}
