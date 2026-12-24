import { Component, ViewEncapsulation, booleanAttribute, computed, inject, input } from '@angular/core';
import type { NumberInput } from '@wireloom/primitives';
import { WlEdgeView, WlPortal, toOptionalNumber } from '@wireloom/primitives';
import { EdgeLabelBox } from './edge-label-box';

/**
 * A label of an edge, as HTML, centred on a point. It is used inside an edge, at the top level of
 * the template and not inside an `svg:` element. A `@defer` with a `hydrate` trigger around it,
 * inside the edge, is not supported; see `WlPortal`.
 *
 * @example
 * ```html
 * <svg:g wlBaseEdge [path]="path().path" />
 * <wl-edge-label [x]="path().labelX" [y]="path().labelY" selectEdgeOnClick>{{ data().label }}</wl-edge-label>
 * ```
 */
@Component({
  selector: 'wl-edge-label',
  imports: [EdgeLabelBox, WlPortal],
  template: `<div
    *wlPortal="'edge-labels'"
    [wlKitEdgeLabel]="selectEdgeOnClick()"
    [class.transparent]="transparent()"
    [style.background]="transparent() ? 'transparent' : null"
    [style.width.px]="width()"
    [style.height.px]="height()"
    [style.transform]="transform()"
    style="position: absolute; pointer-events: all"
    tabindex="-1"
  >
    <ng-content />
  </div>`,
  encapsulation: ViewEncapsulation.None,
  // The element stays where it is written and is empty.
  host: { style: 'display: none' },
})
export class EdgeLabel {
  private readonly edge = inject(WlEdgeView);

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

  /** Centres the label on the point. */
  protected readonly transform = computed(() => {
    const x = this.x() ?? this.edge.labelPosition().x;
    const y = this.y() ?? this.edge.labelPosition().y;
    return `translate(-50%, -50%) translate(${String(x)}px, ${String(y)}px)`;
  });
}
