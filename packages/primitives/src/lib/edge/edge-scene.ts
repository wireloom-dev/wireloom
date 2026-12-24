import { samplePath, type Edge, type EdgeEndpoints } from '@wireloom/kernel';
import { edgeFlags, type EdgeRenderer, type EdgeScene } from '../contracts';

/** How far, in flow units, a line of the scene may be from the curve it stands for. */
const maxError = 0.1;

/** One edge for the scene. The drawing is made again only when one of the first two changes. */
export interface SceneEdge {
  readonly edge: Edge;
  readonly endpoints: EdgeEndpoints | undefined;
  /** The width of the area that reacts to a pointer. */
  readonly interaction: number;
}

interface Drawn extends SceneEdge {
  readonly curves: readonly number[];
}

/**
 * A path as cubic curves of eight numbers. The kernel gives lines within an error, so these are
 * straight ones until it can give the curves themselves (ICR WP-120, path to curves).
 *
 * @throws when the path has other commands than the kernel measures
 */
export function pathCurves(path: string): number[] {
  const curves: number[] = [];
  let from: { x: number; y: number } | undefined;
  for (const to of samplePath(path, maxError)) {
    if (from) {
      const [dx, dy] = [(to.x - from.x) / 3, (to.y - from.y) / 3];
      curves.push(from.x, from.y, from.x + dx, from.y + dy, to.x - dx, to.y - dy, to.x, to.y);
    }
    from = to;
  }
  return curves;
}

/** The buffers of a renderer, kept in step with a list of edges. */
export class EdgeSceneWriter {
  private drawn: readonly Drawn[] = [];
  private scene: EdgeScene | undefined;

  /**
   * @param renderer - what draws the scene
   * @param curvesOf - the curves of an edge whose end points are known
   */
  constructor(
    private readonly renderer: EdgeRenderer,
    private readonly curvesOf: (edge: Edge, endpoints: EdgeEndpoints) => readonly number[],
  ) {}

  /** Writes what differs from the last list, and tells the renderer. */
  sync(edges: readonly SceneEdge[]): void {
    const before = this.drawn;
    const changed: number[] = [];
    let sameShape = this.scene !== undefined && edges.length === before.length;
    const drawn = edges.map((next, index): Drawn => {
      const known = before[index];
      if (known?.edge === next.edge && known.endpoints === next.endpoints) return known;
      const curves = next.endpoints ? this.curvesOf(next.edge, next.endpoints) : [];
      sameShape &&= known?.edge.id === next.edge.id && known.curves.length === curves.length;
      changed.push(index);
      return { ...next, curves };
    });
    this.drawn = drawn;
    if (sameShape && this.scene) {
      for (const index of changed) this.write(this.scene, index);
      if (changed.length > 0) this.renderer.update(changed);
    } else {
      this.scene = this.build();
      this.renderer.setScene(this.scene);
    }
  }

  private build(): EdgeScene {
    const { length } = this.drawn;
    const first = new Uint32Array(length + 1);
    let curves = 0;
    for (const [index, edge] of this.drawn.entries()) first[index + 1] = curves += edge.curves.length / 8;
    const scene: EdgeScene = {
      curves: new Float32Array(curves * 8),
      first,
      flags: new Uint8Array(length),
      interaction: new Float32Array(length),
    };
    for (const index of this.drawn.keys()) this.write(scene, index);
    return scene;
  }

  private write(scene: EdgeScene, index: number): void {
    const drawn = this.drawn[index];
    if (!drawn) return;
    const { edge, endpoints, interaction, curves } = drawn;
    scene.curves.set(curves, (scene.first[index] ?? 0) * 8);
    scene.flags[index] = (edge.selected ? edgeFlags.selected : 0) | (edge.hidden || !endpoints ? edgeFlags.hidden : 0);
    scene.interaction[index] = interaction;
  }
}
