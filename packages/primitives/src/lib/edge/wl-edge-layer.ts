import { Directive } from '@angular/core';

/**
 * The layer the edges are in, on an `svg` element or on an element around several. A renderer
 * package draws its canvas here.
 */
@Directive({ selector: '[wlEdgeLayer]', exportAs: 'wlEdgeLayer', host: { class: 'wl-edge-layer' } })
export class WlEdgeLayer {}
