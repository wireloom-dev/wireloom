import { Component, ViewEncapsulation, booleanAttribute, input } from '@angular/core';
import type { NumberInput } from '@wireloom/primitives';
import { WlPortal, toOptionalNumber } from '@wireloom/primitives';

/** A label of an edge, as HTML, centred on a point. It is used inside an edge. Stub of WP-121. */
@Component({
  selector: 'wl-edge-label',
  imports: [WlPortal],
  template: `<ng-container *wlPortal="'edge-labels'"><ng-content /></ng-container>`,
  encapsulation: ViewEncapsulation.None,
})
export class EdgeLabel {
  /** The centre in flow coordinates. The middle of the edge by default. */
  readonly x = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The centre in flow coordinates. The middle of the edge by default. */
  readonly y = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** A fixed width in pixels. */
  readonly width = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** A fixed height in pixels. */
  readonly height = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * Whether a click on the label selects the edge.
   *
   * @default false
   */
  readonly selectEdgeOnClick = input(false, { transform: booleanAttribute });

  /**
   * Whether the label has no background.
   *
   * @default false
   */
  readonly transparent = input(false, { transform: booleanAttribute });
}
