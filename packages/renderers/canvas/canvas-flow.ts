import { ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { defaults, edgePaths, type Edge, type EdgePathFn, type XYPosition } from '@wireloom/kernel';
import {
  EDGE_PATHS,
  injectExtensions,
  injectFlowRuntime,
  type EdgePathMap,
  type EdgeRenderer,
  type EdgeRendererChoice,
  type EdgeRendererName,
  type EdgeScene,
} from '@wireloom/primitives';
import { appearanceOf, type Appearance } from './appearance';
import type { CanvasEdgeLayerOptions } from './canvas-edge-layer-options';
import type { EdgeCursor } from './edge-cursor';
import type { CanvasEdgeRenderer, RendererHost } from './canvas-edge-renderer';
import { NodePictures, type NodePicture } from './node-pictures';

/** As many edges the selection raises above the nodes are SVG. Nobody follows the order of more. */
const RAISED_IN_SVG = 100;

/** One flow and its canvas: what is drawn there, and what is where on it. */
export class CanvasFlow implements RendererHost {
  /** The element of the flow. */
  readonly root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly runtime = injectFlowRuntime();
  /** The frames of the flow. */
  readonly clock = this.runtime.clock;
  private readonly paths = Object.assign(
    // The name of a type may be one every other object has.
    { __proto__: null },
    edgePaths,
    ...injectExtensions(EDGE_PATHS),
  ) as Partial<EdgePathMap>;
  private readonly markerColor = this.runtime.options.get('defaultMarkerColor');
  /** What draws the edges, and what else could. */
  readonly choice: EdgeRendererChoice;
  /** The size of a label without a `fontSize`. */
  readonly labelFontSize: number;

  private readonly renderer = signal<CanvasEdgeRenderer | null>(null);
  private scene: EdgeScene | undefined;
  /** The widest area around an edge of the scene that reacts to a pointer, or did since the scene was made. */
  private reach = 0;
  private readonly order = signal<ReadonlyMap<string, number>>(new Map());

  /** The edges on the canvas and their place in the order they are painted. */
  readonly drawn = this.order.asReadonly();
  /** The edge whose end the user moves. The connection line stands for it. */
  readonly reconnecting = signal<string | undefined>(undefined);
  /** Whether there is something to draw on. */
  readonly hasCanvas = computed(() => this.renderer() !== null && this.choice.current() !== 'svg');
  /** Whether the nodes are too small to use now. Without a canvas nothing could stand for them. */
  readonly isFar = computed(() => {
    const below = this.options.levelOfDetail?.below;
    return below !== undefined && this.hasCanvas() && this.runtime.viewport.viewport().zoom < below;
  });
  /** The nodes that are drawn. `undefined` without a level of detail. */
  readonly pictures: NodePictures | undefined;
  /** The node with the focus. It keeps its element. */
  readonly focusedNode = signal<string | undefined>(undefined);

  /** The edges that have an element. Set when the flow starts. */
  cursor: EdgeCursor | undefined;

  /**
   * Whether the selection raises more edges than SVG should have. It asks only the edges that a selection can raise:
   * who asks all of them follows all of them, and then each step of a drag goes through the whole graph. An edge at a
   * node inside a group is none of them. It has a stacking order of its own, whatever is selected.
   */
  private readonly manyRaised = computed(() => {
    const { edges, selection } = this.runtime;
    const raised = new Set<string>();
    const isTooMany = (id: string): boolean => {
      if (isRaised(edges.zIndex(id))) raised.add(id);
      return raised.size > RAISED_IN_SVG;
    };
    return (
      selection.edgeIds().some(isTooMany) ||
      selection.nodeIds().some((nodeId) => edges.connections({ nodeId }).some(({ edgeId }) => isTooMany(edgeId)))
    );
  });

  constructor(
    /** What the application asked for. */
    readonly options: CanvasEdgeLayerOptions,
    renderers: readonly EdgeRendererName[],
  ) {
    const first = renderers.find((name) => name === options.renderer) ?? renderers.at(-1) ?? 'canvas';
    this.choice = { available: renderers, current: signal(first) };
    effect(() => {
      this.choice.current();
      this.redraw();
    });
    this.labelFontSize = options.labelFontSize ?? 10;
    this.pictures = options.levelOfDetail && new NodePictures(this, options.levelOfDetail);
  }

  /** Whether an edge looks the same on the canvas, which is below all nodes and all SVG edges. */
  draws(edge: Edge): boolean {
    if (this.choice.current() === 'svg' || !this.look(edge)) return false;
    const zIndex = this.runtime.edges.zIndex(edge.id);
    return zIndex === 0 || (isRaised(zIndex) && this.manyRaised());
  }

  /** Begins to draw. */
  start(renderer: CanvasEdgeRenderer): EdgeRenderer {
    this.renderer.set(renderer);
    return renderer;
  }

  /** Takes the edges that are on the canvas from now on. `undefined` when it goes. */
  shows(scene: EdgeScene | undefined): void {
    this.scene = scene;
    this.reach = 0;
    scene?.interaction.forEach(this.reacts);
    this.order.set(new Map(scene?.edges.map(({ id }, index) => [id, index])));
    if (!scene) this.renderer.set(null);
  }

  /** An edge of the scene reacts to a pointer in an area as wide as this. */
  readonly reacts = (width: number): void => {
    this.reach = Math.max(this.reach, width / 2);
  };

  /** Draws again in the next frame. */
  redraw(): void {
    untracked(this.renderer)?.request();
  }

  /** Draws again now. */
  paint(): void {
    untracked(this.renderer)?.paint();
  }

  /** What an edge looks like. `null` when a canvas cannot draw it as SVG does. */
  look(edge: Edge): Appearance | null {
    return appearanceOf(edge, this.markerColor());
  }

  /** The middle of the label of an edge, from the function of its path. */
  labelPosition(edge: Edge): XYPosition | undefined {
    const endpoints = this.runtime.edges.endpoints(edge.id);
    if (!endpoints) return undefined;
    const path: EdgePathFn = this.paths[edge.type ?? 'default'] ?? edgePaths.default;
    const [, x, y] = path({ ...edge.pathOptions, ...endpoints });
    return { x, y };
  }

  /** Whether the graphics card may draw. */
  usesWebgl(): boolean {
    return untracked(this.choice.current) === 'webgl';
  }

  /** An edge that is not to be seen now, because the user moves one of its ends. */
  leftOut(): string | undefined {
    return untracked(this.reconnecting);
  }

  /** The nodes that are drawn now. */
  nodes(): Iterable<NodePicture> {
    return this.pictures?.take() ?? [];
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
      // The picture of a node is above the edges, as the node is.
      if (this.pictures && spatial.nodesAt(point).some((id) => this.pictures?.has(id))) return undefined;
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
