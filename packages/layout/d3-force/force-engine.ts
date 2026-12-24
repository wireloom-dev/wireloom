import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import type { LayoutEngine, LayoutNode } from '@wireloom/layout';

/** What the simulation is told besides the options every engine has. */
export interface ForceEngineOptions {
  /**
   * How much two nodes push each other away.
   *
   * @default 800
   */
  readonly repulsion?: number;
  /**
   * How many steps a new layout takes. One that starts from an earlier one takes a third.
   *
   * @default 300
   */
  readonly steps?: number;
}

interface Body extends SimulationNodeDatum {
  readonly id: string;
  /** The circle around the node. */
  readonly radius: number;
}

const radiusOf = ({ width, height }: LayoutNode): number => Math.hypot(width, height) / 2;

/** How warm a simulation starts that has only a change to settle; a new one starts with 1. */
const WARM = 0.3;

/**
 * A force layout with `d3-force`: linked nodes pull, all nodes push. For networks without a direction; the
 * direction of the options is ignored.
 *
 * The result is the same for the same graph. `d3-force` is loaded with the first layout, so a server that renders
 * the flow never runs it. A new layout of a graph that has changed starts from where
 * the nodes are. Fixed nodes stay, and the others arrange themselves around them.
 *
 * @param options - what only the simulation has
 *
 * @example
 * ```ts
 * const layout = injectAutoLayout({ engine: forceEngine({ repulsion: 1200 }) });
 * ```
 */
export function forceEngine({ repulsion = 800, steps = 300 }: ForceEngineOptions = {}): LayoutEngine {
  return {
    layout: async ({ nodes, edges, nodeSpacing, layerSpacing, incremental }) => {
      // Its timer asks for `window` as soon as it is imported, which a server must not do.
      const { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } = await import('d3-force');
      const bodies = nodes.map((node): Body => {
        const x = node.x + node.width / 2;
        const y = node.y + node.height / 2;
        return {
          id: node.id,
          radius: radiusOf(node),
          // Without a place d3 puts the bodies on a spiral.
          ...(incremental && { x, y }),
          ...(node.fixed && { fx: x, fy: y }),
        };
      });
      const links = edges.map(({ source, target }): SimulationLinkDatum<Body> => ({ source, target }));
      const simulation = forceSimulation(bodies)
        .force(
          'link',
          forceLink<Body, SimulationLinkDatum<Body>>(links)
            .id(({ id }) => id)
            // The simulation has replaced the ids by the bodies when it asks.
            .distance(({ source, target }) => (source as Body).radius + (target as Body).radius + layerSpacing),
        )
        .force('charge', forceManyBody().strength(-repulsion))
        .force(
          'collide',
          forceCollide<Body>(({ radius }) => radius + nodeSpacing / 2),
        )
        // Keeps parts that are not joined from drifting apart.
        .force('x', forceX(0).strength(0.05))
        .force('y', forceY(0).strength(0.05))
        .stop();
      if (incremental) simulation.alpha(WARM);
      simulation.tick(incremental ? Math.ceil(steps / 3) : steps);
      return {
        positions: nodes.map(({ id, width, height }, index) => {
          const { x = 0, y = 0 } = bodies[index] ?? {};
          return { id, x: x - width / 2, y: y - height / 2 };
        }),
      };
    },
  };
}
