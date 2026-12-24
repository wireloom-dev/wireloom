import { Component, ViewEncapsulation, computed, inject, input, model, numberAttribute } from '@angular/core';
import type { HandleType, XYPosition } from '@wireloom/kernel';
import {
  EdgesState,
  WlPortal,
  WlReconnectAnchor,
  injectEdgeContext,
  toOptionalNumber,
  type NumberInput,
} from '@wireloom/primitives';

/**
 * An area at one end of a custom edge that can be dragged to another handle. Its content is the grip, which
 * is not shown while the end moves. Hide the path of the edge then too, with `reconnecting`.
 *
 * It is HTML in the layer of the edge labels. Write it at the top level of the template of an edge, not
 * inside an `svg:` element. It works also when the option `edgesReconnectable` is off, unless the
 * edge's own `reconnectable` excludes this end.
 *
 * @example
 * ```html
 * @if (!moving()) { <svg:g wlBaseEdge [path]="path()" /> }
 * <wl-edge-reconnect-anchor type="target" [(reconnecting)]="moving" />
 * ```
 */
@Component({
  selector: 'wl-edge-reconnect-anchor',
  imports: [WlPortal, WlReconnectAnchor],
  template: `<div
    *wlPortal="'edge-labels'"
    wlReconnectAnchor
    [type]="type()"
    [dragThreshold]="dragThreshold()"
    [(reconnecting)]="reconnecting"
    [class]="'angular-flow__edge-label angular-flow__edgeupdater angular-flow__edgeupdater-' + type()"
    [style.width.px]="size()"
    [style.height.px]="size()"
    [style.transform]="transform()"
    [style.z-index]="zIndex()"
    style="position: absolute; pointer-events: all; background: transparent"
  >
    @if (!reconnecting()) {
      <ng-content />
    }
  </div>`,
  encapsulation: ViewEncapsulation.None,
  // The element stays where it is written and is empty.
  host: { style: 'display: none' },
})
export class EdgeReconnectAnchor {
  private readonly edge = injectEdgeContext();
  private readonly edges = inject(EdgesState);

  /** The end of the edge that moves. */
  readonly type = input.required<HandleType>();

  /** The centre in flow coordinates. The end of the edge by default. */
  readonly position = input<XYPosition>();

  /**
   * The width and the height in pixels.
   *
   * @default 25
   */
  readonly size = input(25, { transform: numberAttribute });

  /** How many pixels the pointer moves before the end does. The option `connectionDragThreshold` by default. */
  readonly dragThreshold = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** Whether this end is being moved. */
  readonly reconnecting = model(false);

  /** The area is stacked like its edge. */
  protected readonly zIndex = computed(() => this.edges.zIndex(this.edge.id()));

  /** Centres the area on the point. */
  protected readonly transform = computed(() => {
    const { sourceX, sourceY, targetX, targetY } = this.edge;
    const { x, y } =
      this.position() ?? (this.type() === 'source' ? { x: sourceX(), y: sourceY() } : { x: targetX(), y: targetY() });
    return `translate(-50%, -50%) translate(${String(x)}px, ${String(y)}px)`;
  });
}
