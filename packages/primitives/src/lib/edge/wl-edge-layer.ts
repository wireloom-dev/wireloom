import { Directive, ViewContainerRef, computed, inject, signal, type Signal } from '@angular/core';
import { EDGE_LAYER } from './layer-source';

const none: ReadonlySet<string> = new Set();

/**
 * The layer the edges are in, on an `svg` element or on an element around several. It hosts the
 * active `EdgeLayer`: with a renderer package it puts a canvas below the edges and has the edges
 * drawn there that a template offers with `offer()`. The server and the hydration have every edge
 * as SVG.
 *
 * @example
 * ```html
 * <svg wlEdgeLayer>
 *   @for (link of links(); track link.id) {
 *     <svg:g wlEdge [id]="link.id" [source]="link.from" [target]="link.to" #edge="wlEdge">
 *       <svg:path [attr.d]="edge.path()" />
 *     </svg:g>
 *   }
 * </svg>
 * ```
 */
@Directive({ selector: '[wlEdgeLayer]', exportAs: 'wlEdgeLayer', host: { class: 'wl-edge-layer' } })
export class WlEdgeLayer {
  private readonly offered = signal<Signal<readonly string[]> | null>(null);
  /** Injected without a layer too, because hydration has to know that views may follow this element. */
  private readonly container = inject(ViewContainerRef);

  /** The ids of the edges that a canvas draws. A template leaves their SVG out. */
  readonly drawn: Signal<ReadonlySet<string>> =
    inject(EDGE_LAYER, { optional: true })?.start(
      computed(() => this.offered()?.() ?? []),
      this.container,
    ) ?? signal(none);

  /**
   * Offers edges to the layer: those that look exactly as the path of their type, without a
   * component or a template. Leave out what is in `drawn()` from then on.
   *
   * @param ids - the edges, in the order they are painted
   */
  offer(ids: Signal<readonly string[]>): void {
    this.offered.set(ids);
  }
}
