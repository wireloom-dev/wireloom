import {
  DOCUMENT,
  DestroyRef,
  Directive,
  ViewContainerRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { defaults, getPathCurves, type Edge, type EdgeEndpoints } from '@wireloom/kernel';
import { EdgeLayer, EdgesState, FlowDiagnostics, ViewportState, type EdgeRenderer } from '../contracts';
import { shallowEqual } from '../utils/shallow-equal';
import { EdgeCanvas } from './edge-canvas';
import { edgePathOf, injectEdgePaths } from './edge-paths';
import { EdgeSceneWriter } from './edge-scene';
import { SvgEdgeLayer } from './svg-edge-layer';

const none: ReadonlySet<string> = new Set();

/** A renderer at work. */
interface Drawing {
  readonly scene: EdgeSceneWriter;
  readonly draw: () => void;
  readonly end: () => void;
  /** What the scene was made of. Moving the viewport changes nothing in it. */
  synced?: { readonly edges: readonly Edge[]; readonly epoch: number };
}

/**
 * The layer the edges are in, on an `svg` element or on an element around several. It hosts the
 * active `EdgeLayer`: with a renderer package it puts a canvas below the edges and has the edges
 * drawn there that a template offers with `offer()`. The server, the hydration and the first render
 * have every edge as SVG.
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
  private readonly layer = inject(EdgeLayer);
  private readonly edges = inject(EdgesState);
  private readonly viewport = inject(ViewportState);
  private readonly diagnostics = inject(FlowDiagnostics);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly paths = injectEdgePaths();
  /** Injected now, because hydration has to know that views may follow this element. */
  private readonly container = inject(ViewContainerRef);

  private readonly offered = signal<Signal<readonly string[]> | null>(null);
  private readonly drawing = signal<Drawing | null>(null);
  /** The browser cannot do it, or not any more. Every edge is SVG from then on. */
  private readonly failed = signal(false);
  /** Types whose paths have commands that cannot be turned into curves. */
  private readonly svgOnly = signal<ReadonlySet<string | undefined>>(new Set());

  /** The offered edges the layer can draw, in their order. */
  private readonly wanted = computed((): readonly Edge[] => {
    // With the SVG layer nothing here depends on an edge.
    if (this.layer instanceof SvgEdgeLayer || this.failed()) return [];
    const svgOnly = this.svgOnly();
    return (this.offered()?.() ?? []).flatMap((id) => {
      const edge = this.edges.edge(id);
      return edge && !svgOnly.has(edge.type) && this.layer.draws(edge) ? [edge] : [];
    });
  });

  /** The ids of the edges that are drawn on the canvas now. A template leaves their SVG out. */
  readonly drawn: Signal<ReadonlySet<string>> = computed(
    () => (this.drawing() ? new Set(this.wanted().map(({ id }) => id)) : none),
    { equal: shallowEqual },
  );

  constructor() {
    if (this.layer instanceof SvgEdgeLayer) return;
    // It runs after a render in the browser, so never on the server and only when hydration is done.
    afterRenderEffect(() => {
      this.render();
    });
    inject(DestroyRef).onDestroy(() => {
      untracked(this.drawing)?.end();
    });
  }

  /**
   * Offers edges to the layer: those that look exactly as the path of their type, without a
   * component or a template. Leave out what is in `drawn()` from then on.
   *
   * @param ids - the edges, in the order they are painted
   */
  offer(ids: Signal<readonly string[]>): void {
    this.offered.set(ids);
  }

  /** Brings the canvas up to date. The SVG of an edge goes in the same frame, because `drawn` changes here. */
  private render(): void {
    const edges = this.wanted();
    const { width } = this.viewport.size();
    this.viewport.viewport();
    const epoch = this.edges.geometryEpoch();
    if (width === 0) return;
    untracked(() => {
      try {
        if (edges.length > 0 && !this.drawing()) this.start();
        const drawing = this.drawing();
        if (!drawing) return;
        if (drawing.synced?.edges !== edges || drawing.synced.epoch !== epoch) {
          drawing.scene.sync(
            edges.map((edge) => ({
              edge,
              endpoints: this.edges.endpoints(edge.id),
              interaction: edge.interactionWidth ?? defaults.edgeInteractionWidth,
            })),
          );
          drawing.synced = { edges, epoch };
        }
        drawing.draw();
      } catch (error) {
        this.giveUp();
        const reason = error instanceof Error ? error.message : String(error);
        this.diagnostics.report('edge-layer', `The edge layer failed, all edges are SVG now: ${reason}`);
      }
    });
  }

  private start(): void {
    const canvas = this.container.createComponent(EdgeCanvas);
    let renderer: EdgeRenderer | null = null;
    try {
      renderer = this.layer.create(canvas.instance.element);
    } finally {
      if (!renderer) {
        canvas.destroy();
        this.failed.set(true);
      }
    }
    if (!renderer) return;
    const active = renderer;
    canvas.instance.contextLost.subscribe(() => {
      this.giveUp();
    });
    this.drawing.set({
      scene: new EdgeSceneWriter(active, (edge, ends) => this.curvesOf(edge, ends)),
      draw: () => {
        active.draw({
          ...this.viewport.viewport(),
          ...this.viewport.size(),
          dpr: this.window?.devicePixelRatio ?? 1,
        });
      },
      end: () => {
        active.destroy();
        canvas.destroy();
      },
    });
  }

  private giveUp(): void {
    const drawing = untracked(this.drawing);
    this.failed.set(true);
    this.drawing.set(null);
    drawing?.end();
  }

  /** The curves of an edge. A type whose path has none goes back to SVG with the next render. */
  private curvesOf(edge: Edge, endpoints: EdgeEndpoints): readonly number[] {
    const [path] = edgePathOf(this.paths, edge.type)({ ...edge.pathOptions, ...endpoints });
    try {
      return getPathCurves(path);
    } catch {
      this.svgOnly.update((types) => new Set([...types, edge.type]));
      return [];
    }
  }
}
