import {
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
  untracked,
  type Signal,
  type ViewContainerRef,
} from '@angular/core';
import { getPathCurves, type Edge, type EdgeEndpoints } from '@wireloom/kernel';
import { EdgeLayer, EdgesState, FlowDiagnostics, NodesState, ViewportState, type EdgeRenderer } from '../contracts';
import { sameItems } from '../utils/equality';
import { injectIsBrowser } from '../utils/is-browser';
import { EdgeCanvas } from './edge-canvas';
import { edgePathOf, injectEdgePaths } from './edge-paths';
import { createScene, type SyncScene } from './edge-scene';

/** So many edges are asked together whether the layer draws them. After a change at a node only their part is asked. */
const PART = 128;

/** For each flow, what every canvas in it has not taken over yet. The state tells of a change once. */
const pending = new WeakMap<EdgesState, Set<Set<string>>>();

/** A renderer at work. */
interface Drawing {
  readonly sync: SyncScene;
  readonly renderer: EdgeRenderer;
  readonly end: () => void;
}

/**
 * Has the layer of the flow draw edges, for one `wlEdgeLayer`. In no flow without such a layer; see `LayerSource`.
 *
 * @param offered - the edges, in the order they are painted
 * @param container - where the canvas goes
 * @returns the edges the canvas has, which are not in SVG
 */
export function startDrawing(
  offered: Signal<readonly string[]>,
  container: ViewContainerRef,
): Signal<ReadonlySet<string>> {
  const layer = inject(EdgeLayer);
  const edges = inject(EdgesState);
  const nodes = inject(NodesState);
  const viewport = inject(ViewportState);
  const diagnostics = inject(FlowDiagnostics);
  const window = inject(DOCUMENT).defaultView;
  const paths = injectEdgePaths();

  /** The browser cannot do it, or not any more. Every edge is SVG from then on. */
  const failed = signal(false);
  /** Types whose paths have commands that cannot be turned into curves. */
  const svgOnly = signal<ReadonlySet<string | undefined>>(new Set());
  /**
   * Whether the edges of the layer are left out of SVG. From the start, unless the server has sent them: then the
   * hydration needs their elements, and they go when the canvas is there. An element Angular has just made is empty.
   */
  const isTaken = signal(injectIsBrowser() && !inject<ElementRef<Element>>(ElementRef).nativeElement.hasChildNodes());

  const wantedEdge = (id: string): Edge | [] => {
    const edge = edges.edge(id);
    return edge && !svgOnly().has(edge.type) && layer.draws(edge) ? edge : [];
  };
  // The list is often a new one with the same edges.
  const ids = computed(offered, { equal: sameItems });
  const parts = computed(() =>
    Array.from({ length: Math.ceil(ids().length / PART) }, (_, part) =>
      computed(
        () =>
          ids()
            .slice(part * PART, (part + 1) * PART)
            .flatMap(wantedEdge),
        { equal: sameItems },
      ),
    ),
  );
  /** The offered edges the layer can draw, in their order. */
  const wanted = computed((): readonly Edge[] => (failed() ? [] : parts().flatMap((part) => part())));
  const wantedIds = computed(() => wanted().map(({ id }) => id), { equal: sameItems });

  let drawing: Drawing | undefined;
  /** The edges that may have moved since the scene was written. */
  const moved = new Set<string>();
  /** What the scene was made of. Moving the viewport changes nothing in it. */
  let syncedEdges: readonly Edge[] | undefined;
  let syncedEpoch: number | undefined;

  const end = (): void => {
    drawing?.end();
    drawing = undefined;
  };
  const giveUp = (): void => {
    failed.set(true);
    end();
  };

  /** The curves of an edge. A type whose path has none goes back to SVG with the next render. */
  const curvesOf = (edge: Edge, endpoints: EdgeEndpoints): readonly number[] => {
    const [path] = edgePathOf(paths, edge.type)({ ...edge.pathOptions, ...endpoints });
    try {
      return getPathCurves(path);
    } catch {
      svgOnly.update((types) => new Set([...types, edge.type]));
      return [];
    }
  };

  const start = (): Drawing | undefined => {
    const canvas = container.createComponent(EdgeCanvas);
    let made: EdgeRenderer | null = null;
    try {
      made = layer.create(canvas.instance.element);
    } finally {
      if (!made) {
        canvas.destroy();
        failed.set(true);
      }
    }
    if (!made) return undefined;
    const renderer = made;
    canvas.instance.contextLost.subscribe(giveUp);
    const all = pending.get(edges) ?? new Set();
    pending.set(edges, all.add(moved));
    isTaken.set(true);
    return {
      sync: createScene(renderer, (id) => edges.endpoints(id), curvesOf),
      renderer,
      end: () => {
        all.delete(moved);
        renderer.destroy();
        canvas.destroy();
      },
    };
  };

  // It runs after a render in the browser, so never on the server and only when hydration is done.
  afterRenderEffect(() => {
    const list = wanted();
    const size = viewport.size();
    const place = viewport.viewport();
    const epoch = edges.geometryEpoch();
    if (size.width === 0) return;
    // The SVG of an edge goes in the same frame, because the result changes here.
    untracked(() => {
      try {
        if (list.length > 0) drawing ??= start();
        if (!drawing) return;
        if (syncedEpoch !== epoch) {
          for (const id of edges.takeChangedIds(nodes.takeChangedIds('layer'), 'layer')) {
            for (const each of pending.get(edges) ?? []) each.add(id);
          }
        }
        if (syncedEdges !== list || moved.size > 0) drawing.sync(list, moved);
        moved.clear();
        syncedEdges = list;
        syncedEpoch = epoch;
        drawing.renderer.draw({ ...place, ...size, dpr: window?.devicePixelRatio ?? 1 });
      } catch (error) {
        giveUp();
        const reason = error instanceof Error ? error.message : String(error);
        diagnostics.report('edge-layer', `The edge layer failed, all edges are SVG now: ${reason}`);
      }
    });
  });
  inject(DestroyRef).onDestroy(end);

  return computed(() => new Set(isTaken() ? wantedIds() : []));
}
