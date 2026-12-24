import type { Edge } from '@wireloom/kernel';
import { EdgeLayer, type EdgeRenderer, type EdgesState, type Unregister } from '@wireloom/primitives';
import type { CanvasEdgeLayerOptions } from './canvas-edge-layer-options';
import type { CanvasFlow } from './canvas-flow';

/** Draws the edges of every flow that finds it, each on a canvas of its own. */
export class CanvasEdgeLayer extends EdgeLayer {
  private readonly flows = new Map<EdgesState, CanvasFlow>();

  constructor(readonly options: CanvasEdgeLayerOptions) {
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

  override draws(edge: Edge): boolean {
    for (const [edges, flow] of this.flows) if (edges.edge(edge.id) === edge) return flow.draws(edge);
    return false;
  }

  override create(canvas: HTMLCanvasElement): EdgeRenderer | null {
    const context = canvas.getContext('2d');
    // A node may have a flow in it. That one is created later, and it is the one that asks.
    const flow = [...this.flows.values()].filter(({ root }) => root.contains(canvas)).at(-1);
    return context && flow ? flow.start(canvas, context) : null;
  }
}
