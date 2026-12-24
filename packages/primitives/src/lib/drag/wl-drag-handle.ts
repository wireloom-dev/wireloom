import { Directive } from '@angular/core';

/**
 * The part of a node it can be dragged by. A node with a drag handle cannot be dragged by the rest
 * of it.
 */
@Directive({ selector: '[wlDragHandle]', exportAs: 'wlDragHandle', host: { class: 'wl-drag-handle' } })
export class WlDragHandle {}
