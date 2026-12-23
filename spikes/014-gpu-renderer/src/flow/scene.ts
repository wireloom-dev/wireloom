// Pure: the buffers a layer draws from, and hit testing through a uniform grid.
import { distanceToSegment, hullBounds } from './geometry';

export interface EdgeScene {
  /** 8 floats per cubic segment, in flow coordinates. Segments of one edge are adjacent. */
  readonly curves: Float32Array;
  /** Edge `i` owns segments `first[i]` up to `first[i + 1]`. */
  readonly first: Uint32Array;
  /** Per edge: `SELECTED`, `HIDDEN`. Paint belongs to the layer, which themes itself. */
  readonly flags: Uint8Array;
  /** Per edge: interaction width in flow units, what hit testing honours. */
  readonly interaction: Float32Array;
}

export const SELECTED = 1;
/** Not drawn and not hit: the SVG layer shows the edge meanwhile. */
export const HIDDEN = 2;

export interface SceneEdge {
  readonly segments: readonly number[];
  readonly flags: number;
  readonly interaction: number;
}

const CELL = 200;
const key = (x: number, y: number) => x * 100_003 + y;

export function createScene(edges: readonly SceneEdge[]): EdgeScene {
  const first = new Uint32Array(edges.length + 1);
  edges.forEach((edge, i) => (first[i + 1] = (first[i] ?? 0) + edge.segments.length / 8));
  const scene: EdgeScene = {
    curves: new Float32Array((first[edges.length] ?? 0) * 8),
    first,
    flags: new Uint8Array(edges.length),
    interaction: new Float32Array(edges.length),
  };
  edges.forEach((edge, i) => {
    scene.curves.set(edge.segments, (first[i] ?? 0) * 8);
    scene.flags[i] = edge.flags;
    scene.interaction[i] = edge.interaction;
  });
  return scene;
}

/** Stand-in for the kernel `SpatialIndex` (WP-024): one entry per segment, in every cell it covers. */
export class GridHits {
  private readonly cells = new Map<number, number[]>();
  private readonly owner: Uint32Array;
  private readonly boxes: Float32Array;

  constructor(private readonly scene: EdgeScene) {
    const edges = scene.flags.length;
    this.owner = new Uint32Array(scene.curves.length / 8);
    this.boxes = new Float32Array(scene.curves.length / 2);
    for (let e = 0; e < edges; e++)
      for (let s = scene.first[e] ?? 0; s < (scene.first[e + 1] ?? 0); s++) {
        this.owner[s] = e;
        this.insert(s);
      }
  }

  private cellsOf(segment: number, visit: (cell: number) => void): void {
    const b = this.boxes;
    const o = segment * 4;
    for (let x = Math.floor((b[o] ?? 0) / CELL); x <= Math.floor((b[o + 2] ?? 0) / CELL); x++)
      for (let y = Math.floor((b[o + 1] ?? 0) / CELL); y <= Math.floor((b[o + 3] ?? 0) / CELL); y++) visit(key(x, y));
  }

  private insert(segment: number): void {
    const pad = (this.scene.interaction[this.owner[segment] ?? 0] ?? 0) / 2;
    const [x0, y0, x1, y1] = hullBounds(this.scene.curves, segment * 8);
    this.boxes.set([x0 - pad, y0 - pad, x1 + pad, y1 + pad], segment * 4);
    this.cellsOf(segment, (cell) => {
      const list = this.cells.get(cell);
      if (list) list.push(segment);
      else this.cells.set(cell, [segment]);
    });
  }

  /** Call before and after the curves of an edge change. */
  remove(edge: number): void {
    for (let s = this.scene.first[edge] ?? 0; s < (this.scene.first[edge + 1] ?? 0); s++)
      this.cellsOf(s, (cell) => {
        const list = this.cells.get(cell);
        const i = list?.indexOf(s) ?? -1;
        if (i >= 0) list?.splice(i, 1);
      });
  }

  add(edge: number): void {
    for (let s = this.scene.first[edge] ?? 0; s < (this.scene.first[edge + 1] ?? 0); s++) this.insert(s);
  }

  /** The topmost edge within half its interaction width of the point, or -1. */
  hit(x: number, y: number): number {
    let found = -1;
    for (const s of this.cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) {
      const edge = this.owner[s] ?? 0;
      const reach = (this.scene.interaction[edge] ?? 0) / 2;
      const o = s * 4;
      const b = this.boxes;
      if (edge <= found || (this.scene.flags[edge] ?? 0) & HIDDEN) continue;
      if (x < (b[o] ?? 0) || x > (b[o + 2] ?? 0) || y < (b[o + 1] ?? 0) || y > (b[o + 3] ?? 0)) continue;
      if (distanceToSegment(this.scene.curves, s * 8, x, y) <= reach) found = edge;
    }
    return found;
  }
}
