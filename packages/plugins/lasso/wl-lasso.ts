import { Directive, booleanAttribute, input } from '@angular/core';
import { injectLassoGestures, type LassoMode } from './lasso-gesture';
import { registerTool } from './tool';

/**
 * Selection with a free shape. While it is on, a drag draws a line, and on release the nodes inside it are
 * selected, with the edges attached to them. `selectionMode` of the flow says whether a node has to be inside or
 * only touched, and the multi-selection key adds to what is selected.
 *
 * With `lassoMode="replace"` the lasso gets the presses the marquee would get, and the marquee none. With
 * `lassoMode="complement"` it takes a drag on the empty canvas, and the selection key still draws the marquee.
 *
 * @example
 * ```html
 * <wire-loom wlLasso lassoMode="complement" [(nodes)]="nodes" [(edges)]="edges" />
 * ```
 */
@Directive({ selector: 'wire-loom[wlLasso], [wlFlow][wlLasso], wl-flow-provider[wlLasso]' })
export class WlLasso {
  /**
   * Whether the lasso is on.
   *
   * @default true
   */
  readonly wlLasso = input(true, { transform: booleanAttribute });

  /**
   * Whether the lasso replaces the marquee or runs beside it.
   *
   * @default 'replace'
   */
  readonly lassoMode = input<LassoMode>('replace');

  constructor() {
    const gestures = injectLassoGestures();
    registerTool(() => (this.wlLasso() ? gestures[this.lassoMode()] : null));
  }
}
