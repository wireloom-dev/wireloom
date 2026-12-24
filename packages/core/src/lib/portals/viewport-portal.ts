import { Component, ViewEncapsulation, input } from '@angular/core';
import { WlPortal } from '@wireloom/primitives';

/** Renders its content in flow coordinates, above or below the nodes. */
@Component({
  selector: 'wl-viewport-portal',
  imports: [WlPortal],
  template: `<ng-container *wlPortal="target() === 'back' ? 'viewport-back' : 'viewport-front'"
    ><ng-content
  /></ng-container>`,
  encapsulation: ViewEncapsulation.None,
})
export class ViewportPortal {
  /**
   * Whether the content is above the nodes or below the edges.
   *
   * @default 'front'
   */
  readonly target = input<'front' | 'back'>('front');
}
