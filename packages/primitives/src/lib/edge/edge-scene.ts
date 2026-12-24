import { defaults, type Edge, type EdgeEndpoints } from '@wireloom/kernel';
import { edgeFlags, type EdgeRenderer, type EdgeScene } from '../contracts';

/**
 * Brings the scene up to date: writes what differs from the last call, and tells the renderer. With the same list
 * this costs the edges in `moved`, however many others there are.
 *
 * @param edges - the edges in the order they are painted
 * @param moved - the edges that may start or end somewhere else than at the last call
 */
export type SyncScene = (edges: readonly Edge[], moved: ReadonlySet<string>) => void;

/** The line of one edge in the buffer of a scene. */
const lineAt = ({ curves, first }: EdgeScene, place: number): Float32Array =>
  curves.subarray((first[place] ?? 0) * 8, (first[place + 1] ?? 0) * 8);

/**
 * Keeps the buffers of a renderer in step with a list of edges. The functions are asked only about edges that are
 * new or have changed.
 *
 * @param renderer - what draws the scene
 * @param endpointsOf - where an edge starts and ends now: the same object as long as that stays the same
 * @param curvesOf - the line of an edge, eight numbers for each curve
 */
export function createScene(
  renderer: EdgeRenderer,
  endpointsOf: (id: string) => EdgeEndpoints | undefined,
  curvesOf: (edge: Edge, endpoints: EdgeEndpoints) => readonly number[],
): SyncScene {
  let scene: EdgeScene | undefined;
  /** The list of the last call, and the end points of each edge in it. */
  let edges: readonly Edge[] = [];
  let ends: (EdgeEndpoints | undefined)[] = [];
  /** Where each edge is in them and in the scene. */
  let places: ReadonlyMap<string, number> = new Map();

  /** Writes one edge. Its line stays as it is when there is none. */
  const write = (to: EdgeScene, index: number, line: ArrayLike<number> | undefined): void => {
    const edge = edges[index];
    if (!edge) return;
    if (line) to.curves.set(line, (to.first[index] ?? 0) * 8);
    to.flags[index] = (edge.selected ? edgeFlags.selected : 0) | (edge.hidden || !ends[index] ? edgeFlags.hidden : 0);
    to.interaction[index] = edge.interactionWidth ?? defaults.edgeInteractionWidth;
    to.edges[index] = edge;
  };

  return (next, moved) => {
    const isSameList = next === edges;
    const before = ends;
    const now = isSameList ? ends : new Array<EdgeEndpoints | undefined>(next.length);
    const lines = new Map<number, readonly number[]>();
    const changed: number[] = [];
    /** Whether every edge stays where it is in the buffers. */
    let fits = scene?.edges.length === next.length;

    const compare = (edge: Edge, index: number): void => {
      const place = places.get(edge.id) ?? -1;
      const known = scene?.edges[place];
      const last = before[place];
      const at = known && !moved.has(edge.id) ? last : endpointsOf(edge.id);
      now[index] = at;
      fits &&= place === index;
      if (known === edge && at === last) return;
      changed.push(index);
      // Nothing else goes into the function of a path.
      if (known && at === last && known.type === edge.type && known.pathOptions === edge.pathOptions) return;
      const line = at ? curvesOf(edge, at) : [];
      lines.set(index, line);
      fits &&= scene !== undefined && lineAt(scene, place).length === line.length;
    };
    if (isSameList) {
      for (const id of moved) {
        const place = places.get(id);
        const edge = place !== undefined && next[place];
        if (edge) compare(edge, place);
      }
      changed.sort((a, b) => a - b);
    } else {
      next.forEach(compare);
    }

    edges = next;
    ends = now;
    if (scene && fits) {
      for (const index of changed) write(scene, index, lines.get(index));
      if (changed.length > 0) renderer.update(changed);
      return;
    }
    const old = scene;
    const all = next.map(({ id }, index) => lines.get(index) ?? (old ? lineAt(old, places.get(id) ?? -1) : []));
    const first = new Uint32Array(next.length + 1);
    let curves = 0;
    all.forEach((line, index) => (first[index + 1] = curves += line.length / 8));
    const made: EdgeScene = {
      edges: [...next],
      curves: new Float32Array(curves * 8),
      first,
      flags: new Uint8Array(next.length),
      interaction: new Float32Array(next.length),
    };
    all.forEach((line, index) => {
      write(made, index, line);
    });
    places = new Map(next.map(({ id }, index) => [id, index]));
    scene = made;
    renderer.setScene(made);
  };
}
