import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { EdgesState, SpatialService, WlEdgeLayer } from '@wireloom/primitives';
import { listsOf, without } from '../nodes/shown-ids';
import { EdgeLooks } from './edge-looks';
import { EdgeWrapper } from './edge-wrapper';
import { MarkerDefinitions } from './marker-definitions';
import { ReconnectHover } from './reconnect-hover';

/** The edges of a flow, one `svg` each, and the markers they use. The active `EdgeLayer` may draw some of them. */
@Component({
  selector: 'div[wlKitEdges]',
  imports: [EdgeWrapper, MarkerDefinitions],
  template: `
    @if (markers().length > 0) {
      <svg wlKitMarkers></svg>
    }
    @for (list of lists(); track list) {
      @for (id of ids(); track id) {
        <svg wlKitEdge [id]="id"></svg>
      }
    }
  `,
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlEdgeLayer],
  providers: [EdgeLooks, ReconnectHover],
  host: { class: 'angular-flow__edges' },
})
export class EdgeRenderer {
  private readonly edges = inject(EdgesState);
  private readonly layer = inject(WlEdgeLayer);
  private readonly visible = inject(SpatialService).visibleEdgeIds;

  protected readonly markers = this.edges.markers;

  /** The edges in SVG. Nothing about a single edge is read here, or all of them would run with it. */
  protected readonly ids = computed(() => without(this.visible(), this.layer.drawn()));

  protected readonly lists = listsOf(this.ids);

  constructor() {
    const looks = inject(EdgeLooks);
    // Only the path of a type can be drawn by something else than Angular.
    const plain = computed(() =>
      this.visible().filter((id) => {
        const edge = this.edges.edge(id);
        return edge && !edge.hidden && !looks.of(edge.type).view;
      }),
    );
    this.layer.offer(plain);
  }
}
