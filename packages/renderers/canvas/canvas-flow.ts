import { ElementRef, computed, inject, signal, untracked } from '@angular/core';
import { defaults, edgePaths, type Edge, type EdgePathFn, type XYPosition } from '@wireloom/kernel';
import {
  EDGE_PATHS,
  injectExtensions,
  injectFlowRuntime,
  type EdgePathMap,
  type EdgeRenderer,
  type EdgeScene,
} from '@wireloom/primitives';
import { appearanceOf, type Appearance } from './appearance';
import type { CanvasEdgeLayerOptions } from './canvas-edge-layer-options';
import type { EdgeCursor } from './edge-cursor';
import { CanvasEdgeRenderer, type Boxes, type RendererHost } from './canvas-edge-renderer';

/** As many edges the selection raises above the nodes are SVG. Nobody follows the order of more. */
const RAISED_IN_SVG = 100;

/** One flow and its canvas: what is drawn there, and what is where on it. */
export class CanvasFlow implements RendererHost {
  readonly root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly runtime = injectFlowRuntime();
  readonly clock = this.runtime.clock;
  private readonly paths = Object.assign(
    // The name of a type may be one every other object has.
    { __proto__: null },
    edgePaths,
    ...injectExtensions(EDGE_PATHS),
  ) as Partial<EdgePathMap>;
  private readonly markerColor = this.runtime.options.get('defaultMarkerColor');
  readonly labelFontSize: number;

  private readonly renderer = signal<CanvasEdgeRenderer | null>(null);
  private scene: EdgeScene | undefined;
  /** The widest area around an edge of the scene that reacts to a pointer. */
  private reach = 0;
  private readonly order = signal<ReadonlyMap<string, number>>(new Map());

  /** The edges on the canvas and their place in the order they are painted. */
  readonly drawn = this.order.asReadonly();
  /** The edge whose end the user moves. The connection line stands for it. */
  readonly reconnecting = signal<string | undefined>(undefined);
  /** Whether the nodes are too small to use now. Without a canvas nothing could stand for them. */
  readonly isFar = computed(() => {
    const below = this.options.levelOfDetail?.below;
    return below !== undefined && this.renderer() !== null && this.runtime.viewport.viewport().zoom < below;
  });
  /** The node with the focus. It stays real. */
  readonly focusedNode = signal<string | undefined>(undefined);

  /** The edges that have an element. Set when the flow starts. */
  cursor: EdgeCursor | undefined;

  /** Whether the selection raises more edges than SVG should have. */
  private readonly manyRaised = computed(() => {
    const { edges } = this.runtime;
    let raised = 0;
    for (const id of edges.ids()) if (isRaised(edges.zIndex(id)) && ++raised > RAISED_IN_SVG) return true;
    return false;
  });

  constructor(readonly options: CanvasEdgeLayerOptions) {
    this.labelFontSize = options.labelFontSize ?? 10;
  }

  /** Whether an edge looks the same on the canvas, which is below all nodes and all SVG edges. */
  draws(edge: Edge): boolean {
    if (!this.look(edge)) return false;
    const zIndex = this.runtime.edges.zIndex(edge.id);
    return zIndex === 0 || (isRaised(zIndex) && this.manyRaised());
  }

  /** Begins to draw. */
  start(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): EdgeRenderer {
    const renderer = new CanvasEdgeRenderer(canvas, context, this);
    this.renderer.set(renderer);
    return renderer;
  }

  shows(scene: EdgeScene | undefined): void {
    this.scene = scene;
    this.reach = (scene?.interaction.reduce((widest, width) => Math.max(widest, width), 0) ?? 0) / 2;
    this.order.set(new Map(scene?.edges.map(({ id }, index) => [id, index])));
    if (!scene) this.renderer.set(null);
  }

  /** Draws again in the next frame. */
  redraw(): void {
    untracked(this.renderer)?.request();
  }

  look(edge: Edge): Appearance | null {
    return appearanceOf(edge, this.markerColor());
  }

  labelPosition(edge: Edge): XYPosition | undefined {
    const endpoints = this.runtime.edges.endpoints(edge.id);
    if (!endpoints) return undefined;
    const path: EdgePathFn = this.paths[edge.type ?? 'default'] ?? edgePaths.default;
    const [, x, y] = path({ ...edge.pathOptions, ...endpoints });
    return { x, y };
  }

  leftOut(): string | undefined {
    return untracked(this.reconnecting);
  }

  nodes(): readonly [Boxes, Boxes] | null {
    return untracked(this.boxes);
  }

  /** The nodes that are rectangles now. */
  readonly boxes = computed((): readonly [Boxes, Boxes] | null => {
    if (!this.isFar()) return null;
    const { nodes } = this.runtime;
    const groups: number[] = [];
    const others: number[] = [];
    for (const id of nodes.ids()) {
      const bounds = this.isReal(id) || nodes.node(id)?.hidden ? undefined : nodes.geometry(id)?.bounds;
      if (bounds) (nodes.children(id).length > 0 ? groups : others).push(bounds.x, bounds.y, bounds.x2, bounds.y2);
    }
    return [groups, others];
  });

  /** Whether a node keeps its element, however small it is. */
  isReal(id: string): boolean {
    return !this.isFar() || this.runtime.nodes.node(id)?.selected === true || this.focusedNode() === id;
  }

  /**
   * The topmost edge of the canvas at a point, by the rules of SVG: its line with the area around it, or its label.
   *
   * @param point - the point in flow coordinates
   */
  edgeAt(point: Readonly<XYPosition>): string | undefined {
    return untracked(() => {
      const { scene } = this;
      const renderer = this.renderer();
      if (!scene || !renderer) return undefined;
      const { spatial } = this.runtime;
      // A rectangle is above the edges, as the node is.
      if (this.isFar() && spatial.nodesAt(point).length > 0) return undefined;
      const order = this.order();
      const isHit = (id: string): boolean => {
        const width = scene.interaction[order.get(id) ?? -1];
        return width !== undefined && (width / 2 >= this.reach || spatial.edgesAt(point, width / 2).includes(id));
      };
      const line = spatial.edgesAt(point, this.reach).find(isHit);
      const label = renderer.labelAt(point);
      return (order.get(line ?? '') ?? -1) > (order.get(label ?? '') ?? -1) ? line : label;
    });
  }
}

/** Whether a stacking order is the one of a selection and nothing else, such as a node inside another. */
const isRaised = (zIndex: number): boolean => zIndex !== 0 && zIndex % defaults.selectedEdgeZ === 0;
