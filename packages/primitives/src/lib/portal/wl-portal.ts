import { Directive, input } from '@angular/core';
import type { PortalTarget } from '../types';

/**
 * Renders its template in another layer of the flow. The template keeps the injector of the place
 * it is written in, so a portal inside a node still knows that node.
 *
 * @example
 * ```html
 * <div *wlPortal="'viewport-front'">Above the nodes, moves with them</div>
 * ```
 */
@Directive({ selector: '[wlPortal]' })
export class WlPortal {
  /** The layer. */
  readonly wlPortal = input.required<PortalTarget>();
}
