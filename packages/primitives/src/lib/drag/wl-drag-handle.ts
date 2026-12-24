import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { ElementRegistry } from '../contracts';
import { NODE_ID } from '../tokens';
import { addDragHandle } from './drag-handles';

/**
 * The part of a node it can be dragged by. A node with a drag handle cannot be dragged by the rest
 * of it. Outside a node it does nothing.
 *
 * @example
 * ```html
 * <header wlDragHandle>Move me</header>
 * <p>Not here.</p>
 * ```
 */
@Directive({ selector: '[wlDragHandle]', exportAs: 'wlDragHandle', host: { class: 'wl-drag-handle' } })
export class WlDragHandle {
  constructor() {
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    const elements = inject(ElementRegistry, { optional: true });
    const nodeId = inject(NODE_ID, { optional: true });
    if (!elements || !nodeId) return;
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(elements.register(element, () => ({ kind: 'drag-handle', id: nodeId() })));
    destroyRef.onDestroy(addDragHandle(elements, nodeId));
  }
}
