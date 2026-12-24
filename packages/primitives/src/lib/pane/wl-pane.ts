import { Directive } from '@angular/core';

/** The surface behind the nodes. Dragging it moves the viewport or selects, and its clicks are the ones of the pane. */
@Directive({ selector: '[wlPane]', exportAs: 'wlPane', host: { class: 'wl-pane' } })
export class WlPane {}
