import { Component, ViewEncapsulation, computed, inject, linkedSignal, untracked, type Signal } from '@angular/core';
import { rectToRendererRect } from '@wireloom/kernel';
import { EdgesState, FlowOptions, SpatialService, ViewportState, WlEdgeLayer } from '@wireloom/primitives';
import { listsOf, without } from '../nodes/shown-ids';
import { EdgeSurroundings } from './edge-surroundings';
import { EdgeWrapper } from './edge-wrapper';
import { MarkerDefinitions } from './marker-definitions';
import { ReconnectHover } from './reconnect-hover';

/** The edges in view and around it. */
interface EdgesAround {
  /** In the order of all edges, and with every edge that was in view. */
  readonly ids: readonly string[];
  readonly has: ReadonlySet<string>;
  /** How wide the view was, in units of the flow. */
  readonly width: number;
}

/**
 * The edges a layer may draw. Without `onlyRenderVisibleElements` they are all edges. With it they are the ones in view
 * and around it, and stay the same list for as long as no edge in view is missing. Nearly every step of a pan changes
 * what is in view, and another list costs a layer more than edges nobody sees.
 *
 * The edges in view are asked for anyway, for the ones in SVG. A node that moves leaves them as they are, so it costs
 * nothing here.
 */
function injectEdgesForLayer(): Signal<readonly string[]> {
  const edges = inject(EdgesState);
  const spatial = inject(SpatialService);
  const { size, viewport } = inject(ViewportState);
  const culling = inject(FlowOptions).get('onlyRenderVisibleElements');
  const source = () => {
    const { x, y, zoom } = viewport();
    const view = rectToRendererRect({ x: 0, y: 0, ...size() }, [x, y, zoom]);
    return { view, visible: spatial.visibleEdgeIds(), all: edges.ids() };
  };
  const around = linkedSignal<ReturnType<typeof source>, EdgesAround>({
    source,
    computation: ({ view, visible, all }, previous) => {
      const { x, y, width, height } = view;
      if (
        previous?.source.all === all &&
        // From close by, most of what was around is far away.
        previous.value.width <= 2 * width &&
        (previous.source.visible === visible || visible.every((id) => previous.value.has.has(id)))
      ) {
        return previous.value;
      }
      const area = { x: x - width / 8, y: y - height / 8, width: 1.25 * width, height: 1.25 * height };
      // Who asks would follow every edge in the answer, and be asked about all of them when one node moves.
      const near = untracked(computed(() => spatial.edgesIn(area)));
      // The hidden ones in view are not in the answer.
      const has = new Set([...near, ...visible]);
      return { ids: has.size === near.length ? near : all.filter((id) => has.has(id)), has, width };
    },
  });
  return computed(() => (culling() ? around().ids : spatial.visibleEdgeIds()));
}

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
  providers: [EdgeSurroundings, ReconnectHover],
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
    const around = inject(EdgeSurroundings);
    const ids = injectEdgesForLayer();
    // Only the path of a type can be drawn by something else than Angular.
    const plain = computed(() =>
      ids().filter((id) => {
        const edge = this.edges.edge(id);
        return edge && !edge.hidden && !around.look(edge.type).view;
      }),
    );
    this.layer.offer(plain);
  }
}
