import type { Edge } from '@wireloom/kernel';
import {
  EdgeLayer,
  type EdgeRenderer,
  type EdgeRendererChoice,
  type EdgeRendererName,
  type EdgesState,
  type Unregister,
} from '@wireloom/primitives';
import type { CanvasEdgeLayerOptions } from './canvas-edge-layer-options';
import { CanvasEdgeRenderer } from './canvas-edge-renderer';
import type { CanvasFlow } from './canvas-flow';

/** Draws the edges of every flow that finds it, each on a canvas of its own. */
export class CanvasEdgeLayer extends EdgeLayer {
  private readonly flows = new Map<EdgesState, CanvasFlow>();
  /** What can draw edges here, the fastest at the end. */
  readonly renderers: readonly EdgeRendererName[] = ['svg', 'canvas'];

  constructor(
    /** What the application asked for. */
    readonly options: CanvasEdgeLayerOptions,
  ) {
    super();
  }

  /**
   * Adds a flow. An application provides one layer for all its flows, and the contract does not say which one asks.
   *
   * @param edges - the edges of the flow, which stand for it
   * @param flow - what the layer needs of it
   */
  connect(edges: EdgesState, flow: CanvasFlow): Unregister {
    this.flows.set(edges, flow);
    return () => {
      this.flows.delete(edges);
    };
  }

  /** The flow these edges are of. */
  flowOf(edges: EdgesState): CanvasFlow | undefined {
    return this.flows.get(edges);
  }

  /** What draws the edges of a flow, and what else could. */
  override choiceOf(edges: EdgesState): EdgeRendererChoice | undefined {
    return this.flows.get(edges)?.choice;
  }

  /** Whether the flow of an edge draws it here. All others are SVG. */
  override draws(edge: Edge): boolean {
    for (const [edges, flow] of this.flows) if (edges.edge(edge.id) === edge) return flow.draws(edge);
    return false;
  }

  /** Makes what draws on a canvas. `null` when the browser has no context for it. */
  override create(canvas: HTMLCanvasElement): EdgeRenderer | null {
    const context = canvas.getContext('2d');
    // A node may have a flow in it. That one is created later, and it is the one that asks.
    const flow = [...this.flows.values()].filter(({ root }) => root.contains(canvas)).at(-1);
    return context && flow ? flow.start(this.rendererOf(flow, canvas, context)) : null;
  }

  /** Makes what draws on the canvas of a flow. */
  protected rendererOf(
    flow: CanvasFlow,
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
  ): CanvasEdgeRenderer {
    return new CanvasEdgeRenderer(canvas, context, flow);
  }
}
