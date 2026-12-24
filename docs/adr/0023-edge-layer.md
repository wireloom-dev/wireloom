# ADR-0023: The edge layer draws, the primitives hit-test, WASM only computes

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-014, amends [ADR-0007](0007-renderer-seam.md)

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

- **No hit test in the layer**, against ADR-0007, which is corrected. `SpatialService.edgesAt` answers for every layer, with one implementation instead of one per backend. The measurements below are the reason.
- The layer is provided through the token `EDGE_LAYER`. The flow provides the contract `EdgeLayer` itself and takes the nearest layer it finds under the token, so a flow without a renderer package has the SVG default. A package wraps the token in a provide function, as below.
- The packages are enabled with `provideCanvasEdgeLayer()` and `provideWebglEdgeLayer()`, the names of the plan.
- Names: `EdgeLayerView` for `LayerView`, and one object `edgeFlags` (`selected`, `hidden`) for the two constants.
- **WASM fallback.** It agrees with the WASM kernel within a stated tolerance and need not be identical; ADR-0007 is corrected.
- WebGPU and an OffscreenCanvas worker are not planned. The contract does not stand in their way, except that `create` is synchronous.

## After WP-421

The Canvas layer was measured in the library against its own SVG layer, with the scenarios of the benchmark, 1,000 to 10,000 nodes and one to ten edges per node ([report](../../plan/reports/WP-421.md)). **The sizes in the table of section 1 are not confirmed. They are replaced by this:**

- SVG is the choice for every size measured, unless one of the two cases below applies. The SVG layer of the library moves one transform for a pan, while that of the spike did more, and a canvas is painted again for each step.
- Canvas is faster where many edges change at once: selecting everything takes 0.5 to 0.7 of the time of SVG. One dragged node, a pan, a zoom and the first render are as fast as SVG or slower.
- The level of detail for nodes (section 5) is what makes a large graph fast from far away: 0.2 to 0.4 of the time for pan and zoom.

The runs shared a machine, and the layer wrote its scene again for each step of a pan, which it does not any more (`plan/icr/WP-421-sync-only-changes.md`). WP-422 measures SVG and Canvas again on a quiet machine, above 10,000 edges as well, before it builds on a size from which WebGL wins.

## Context

ADR-0007 asked for a renderer seam and left open the `EdgeLayer` surface, the level-of-detail rule, the crossover points and which WASM kernels pay. WP-014 built SVG, Canvas 2D and WebGL2 edge layers behind one prototype contract in `spikes/014-gpu-renderer` (Angular 22.3.4, zoneless, server rendered) and measured them: `node spikes/014-gpu-renderer/run.mjs` (behaviour and WASM), `node spikes/014-gpu-renderer/measure.mjs` (frame times).

Machine: i9-10900KF, Chromium from Playwright on the real GPU (D3D11), pane 1200x800, 2,000 DOM nodes, the whole graph in view, vsync off. Shared with other running agents: read differences under about 20% as noise.

**Frame time, ms per frame** (one state change, one change detection, one frame; 16.7 is 60 frames a second). Run on the final code:

| Edges | Layer | DPR 1: pan / zoom / drag | DPR 2: pan / zoom / drag |
|---|---|---|---|
| 0 (nodes only) | none | 10.6 / 9.9 / 10.1 | 10.4 / 9.6 / 7.6 |
| 1,000 | SVG | 15.7 / 11.5 / 19.3 | 17.8 / 11.9 / 16.9 |
| 1,000 | Canvas 2D | 11.4 / 15.4 / 8.1 | 11.3 / 11.4 / 6.0 |
| 1,000 | WebGL2 | 12.5 / 13.8 / 7.4 | 13.6 / 13.8 / 7.1 |
| 5,000 | SVG | 33.4 / 18.4 / 29.1 | 36.8 / 22.5 / 33.5 |
| 5,000 | Canvas 2D | 8.6 / 14.5 / 7.1 | 9.2 / 14.3 / 7.0 |
| 5,000 | WebGL2 | 9.1 / 15.3 / 8.9 | 10.4 / 14.5 / 8.6 |
| 20,000 | SVG | 62.9 / 53.2 / 80.2 | 83.6 / 54.0 / 99.7 |
| 20,000 | Canvas 2D | 11.4 / 13.2 / 7.9 | 14.8 / 17.1 / 11.2 |
| 20,000 | WebGL2 | 8.5 / 11.7 / 4.7 | 13.9 / 15.3 / 9.0 |
| 100,000 | SVG | 258.0 / 347.0 / 341.6 | 403.1 / 440.5 / 529.4 |
| 100,000 | Canvas 2D | 26.0 / 33.6 / 20.4 | 29.1 / 29.3 / 20.5 |
| 100,000 | WebGL2 | 14.0 / 17.1 / 10.7 | 11.2 / 14.4 / 9.6 |

An earlier run agrees within noise except SVG at 20,000, which it measured up to twice as fast (33 to 111 ms), and SVG at 100,000, up to 520 ms. Script time per frame at 100,000: SVG 100 to 230 ms, Canvas 14 to 18 ms, WebGL 2 to 4 ms.

**Hit testing**, interaction width 20, 200 points on and near edges, two runs:

| Edges | Grid index: build once | Grid index: query | Colour picking: query |
|---|---|---|---|
| 5,000 | 2 to 3 ms | 0.01 to 0.02 ms | 0.4 to 1.1 ms |
| 20,000 | 6 to 10 ms | 0.04 to 0.05 ms | 1.6 to 2.2 ms |
| 100,000 | 28 to 47 ms | 0.16 to 0.17 ms | 4.6 to 4.8 ms |

Both found a hit or a miss at the same points (100%) and the same edge at 99% of them; the rest are points within reach of two edges.

**Server rendering**, SVG as every backend does it: 1,000 edges 0.19 s and 0.4 MB of HTML, 5,000 edges 0.36 s and 1.6 MB, 20,000 edges 1.2 s and 6 MB. First paint of a client render (bootstrap to drawn) is about the same for all three layers: 0.4 to 0.6 s at 5,000, 4 to 6 s at 100,000.

## Decision

### 1. Backends

These sizes come from the spike and do not hold for the library, see "After WP-421".

| Backend | Use it | Why |
|---|---|---|
| SVG (default) | up to about **1,000** edges | Panning and dragging already take 16 to 22 ms at 1,000, and about 30 ms at 5,000. |
| Canvas 2D (WP-421) | from about **1,000** to **20,000** edges | Wins over SVG from 1,000 for pan and drag; stays within about 17 ms, close to the nodes alone, up to 20,000. |
| WebGL2 (WP-422) | above about **20,000** edges | The only one near 60 frames a second at 100,000 (10 to 17 ms); Canvas takes 20 to 34 ms there. Below that it gains little over Canvas. |

The default stays SVG. Canvas and WebGL are extension packages enabled by one provider and no template change.

### 2. The contract WP-001 freezes

In `packages/primitives`, `contracts/edge-layer.ts`:

```ts
/** A packed view of the edges a layer draws. The primitives own the buffers and change them in place. */
export type EdgeScene = Readonly<{
  /** 8 numbers per cubic segment (start, control 1, control 2, end), flow coordinates, paint order. */
  curves: Float32Array;
  /** Edge `i` owns segments `first[i]` up to `first[i + 1]`; `first.length` is the edge count + 1. */
  first: Uint32Array;
  /** Per edge: `EDGE_SELECTED = 1`, `EDGE_HIDDEN = 2`. */
  flags: Uint8Array;
  /** Per edge: interaction width in flow units. */
  interaction: Float32Array;
}>;

/** The viewport, the pane size in CSS pixels and the device pixel ratio. */
export type LayerView = Readonly<Viewport & { width: number; height: number; dpr: number }>;

export type EdgeRenderer = {
  /** A new set of edges, or a changed number of segments. */
  setScene(scene: EdgeScene): void;
  /** Geometry or flags of these edges changed in place. */
  update(edges: readonly number[]): void;
  draw(view: LayerView): void;
  destroy(): void;
};

export abstract class EdgeLayer {
  /** False keeps the edge in the SVG layer. */
  abstract draws(edge: Readonly<Edge>): boolean;
  /** Browser only, after hydration. Null (no context) keeps every edge in SVG. */
  abstract create(canvas: HTMLCanvasElement): EdgeRenderer | null;
}
```

A layer is provided with `{ provide: EdgeLayer, useClass: ... }`, wrapped by the package as `provideCanvasEdges()` or `provideWebGlEdges()`. Without a provider no scene, index or canvas exists.

Duties of the primitives (`wlEdgeLayer`):

- Render SVG on the server and during hydration, whatever is provided. After hydration create the `<canvas aria-hidden="true">`, call `create`, and only then drop the SVG of the edges the layer draws. Null, a throw or `webglcontextlost` puts them back.
- Build the scene, keep it current, and call `draw` from `afterRenderEffect`.
- Answer hit tests for canvas edges from the `SpatialIndex` and the segments. The layer has no `hitTest`.

This replaces the sentence of ADR-0007 that the layer "answers hit tests": see the table. One implementation serves every backend.

### 3. Hybrid mode and z-order

1. The canvas is below the SVG edge layer and below the nodes. Within it, paint order is array order.
2. An edge stays in SVG when `draws` is false. Both shipped layers say false for: a custom type, component or template; a label; a marker, until the layer paints markers; `animated`; `style` or `className`; a `zIndex` other than 0, including elevation on selection.
3. SVG edges therefore paint above all canvas edges. This differs from the all-SVG order only between a built-in edge and an earlier one that could not be drawn, at equal `zIndex`.
4. The edge being reconnected and the edge under the keyboard cursor are promoted to SVG and flagged `EDGE_HIDDEN` in the scene.
5. A layer takes its paint from the theme's CSS custom properties (browser only). It never reads classes or attributes.

### 4. Server rendering and accessibility

- The server renders SVG. A large graph therefore pays for SVG once even with a GPU layer: see the server table. Applications with very large graphs should render a `fitView` subset on the server (`onlyRenderVisibleElements` with `width` and `height`).
- Canvas edges are reached through one tab stop labelled with their count. Arrow keys move a cursor through them; the edge under it becomes a real focused SVG element with upstream's `role` and `aria-label`, the viewport pans to it, Enter selects, Escape returns. The DOM cost does not grow with the graph, and axe reports nothing.
- Difference from upstream, only with a GPU layer: canvas edges are not separate tab stops.

### 5. Level of detail for nodes

A level of detail lives inside the Canvas and WebGL packages. **It needs no contract in the primitives.** Below a zoom threshold (the spike uses 0.5) the package draws all node rectangles on its own canvas as one path, read from the public store, and hides the node layer with `visibility: hidden` from its stylesheet; a selected or focused node sets `visibility: visible` and stays real.

| Nodes, zoomed out, ms per frame (pan / zoom / drag) | DOM | hidden + proxies | DOM removed + proxies | back to DOM: hidden / removed |
|---|---|---|---|---|
| 2,000 | 10 / 12 / 8 | 4 / 4 / 5 | 2 / 2 / 1 | 54 / 94 ms |
| 5,000 | 32 / 32 / 16 | 6 / 5 / 7 | 2 / 2 / 2 | 69 / 178 ms |
| 20,000 | 83 / 95 / 45 | 13 / 12 / 21 | 4 / 4 / 3 | 234 / 523 ms |

- Hiding takes 20,000 nodes from 11 to about 75 frames a second and keeps component state, measured handle bounds and focus.
- Removing the DOM is 3 to 7 times cheaper still, but it needs the primitives to stop rendering nodes, loses component state and costs half a second to come back at 20,000. Not worth a frozen contract now; if WP-422 needs it, it is an additive interface change (an optional token that filters the rendered node ids, next to `onlyRenderVisibleElements`).
- Draw proxies as one path or as instanced quads. One `drawImage` sprite per node cost about 3 µs each: 60 to 80 ms a frame at 20,000, as slow as the DOM it replaced.
- A hidden node takes no pointer events: below the threshold a node cannot be clicked or dragged unless the package hit tests the proxies. The level of detail is therefore off unless asked for.

### 6. WASM

WASM computes, it never draws. Kernels in Rust (`wasm32-unknown-unknown`, `simd128`), 23 KB, against the same algorithms in JavaScript, Node 24, ranges over seven runs on a loaded machine. "Copied" includes copying inputs in and results out of linear memory.

| Kernel (size that matters) | Speed-up in place | Speed-up copied | Ship |
|---|---|---|---|
| Force layout repulsion, hand written f32x4 SIMD (200 to 5,000 nodes) | 4.4 to 5.5x (outliers 2.9x, 8.6x) | 4.3 to 5.2x (outliers 3x, 8.6x) | **yes** |
| Orthogonal routing, A* (100 routes, 100x100 and 300x300) | 1.4 to 3.9x, median 2.1x | 1.7 to 3.9x, median 2.3x | **only if WP-423 confirms 2x** on a quiet machine |
| Force step, compiled scalar f64, bit identical (1,000 and 5,000 nodes) | 0.7 to 1.6x | 0.5 to 1.7x | no |
| Bezier bounds (1,000 to 100,000 curves) | 1.2 to 1.5x | 1.1 to 1.9x | no |
| Spatial query, linear scan (100,000 boxes): compiled / hand SIMD | 1.3 to 1.5x / 2.1 to 5x | 0.8 to 0.9x / 1.0 to 1.5x | no |

- Crossing the boundary costs 3 to 6 ns a call, so only a kernel called per element would feel it. Copying is what hurts: it removes the whole gain of the scan.
- A worker round trip costs about 0.05 to 0.1 ms with transferred buffers at any size, 2.5 to 5.5 ms for 800,000 copied floats.
- Spatial queries stay in JavaScript: a grid index answers in under 0.2 ms at 100,000 edges, which no WASM scan approaches.
- **One change to ADR-0007:** "a JavaScript fallback with identical results" cannot hold for the SIMD kernel, which sums in another order in f32. The fallback must agree within a stated tolerance (the spike checks 1%).

### 7. OffscreenCanvas worker and WebGPU

Recorded, not built. Both APIs exist in the measured Chromium (`transferControlToOffscreen`, `navigator.gpu`).

- **OffscreenCanvas**: feasible behind this contract without changing it. `create` transfers the canvas; `setScene`, `update` and `draw` post messages; hit testing is already on the main thread. It helps Canvas 2D, whose cost is script, and needs the scene copied or in a `SharedArrayBuffer` (cross-origin isolation). Not worth it before WP-421 shows main-thread cost matters.
- **WebGPU**: feasible as a fourth layer behind the same contract. Edge drawing here is bound by fill and vertex count, which WebGPU does not change, and `create` would have to become asynchronous. Do not plan it now.

## What a renderer needs from the kernel

WP-023 (edges):

- `getEdgeSegments(type, params, out: Float32Array, offset: number): void` and `edgeSegmentCount(type): number` for the five built-in types: the same geometry as the path strings, as cubics (lines and quadratics raised to cubics), with a fixed count per type (degenerate segments pad smoothstep), so a drag rewrites in place. `samplePath(path: string)` would mean printing and parsing a string per edge per frame.
- `getCubicBounds(curves, offset)`: the control-hull box is enough for culling and indexing and is allocation free.
- `getDistanceToCubic(curves, offset, x, y)`: numeric, for hit testing. `getNearestPointOnPath` takes a string.

WP-024 (spatial):

- `SpatialIndex` as declared suits it, with one entry per edge (or per segment, id `edge:segment`), rectangles padded by half the interaction width, `load` for the first build and `update` for a drag. `update` must not be linear in the number of entries.
- `at(point)` returns candidates; the exact test and "topmost wins" (paint order) stay with the caller.
- `search(rect)` for visible-edge culling must be able to fill a caller-owned array or visit entries, to avoid an allocation per frame.

## Consequences

- A WASM kernel adds a Rust toolchain (`wasm32-unknown-unknown`, no crates) to the build. WP-423 has to ask for it, or commit the built binaries.
- Core carries the contract, the hand-over after hydration, the scene builder and the keyboard cursor; no bytes of any GPU code.
- Canvas hit testing and SVG hit testing are two implementations and need one shared test suite, as ADR-0007 says.
- A client render builds the SVG first and then hands over, as a hydration must. Skipping that for a render that is not a hydration would shorten the first paint of a very large graph; WP-421 can try it, the contract does not change.
- Arrowheads, dashed and animated strokes and labels are not drawn by the spike layers. Until WP-421 and WP-422 draw them, such edges stay in SVG, so a graph with `markerEnd` on every edge gains nothing: markers are the first thing those packages must add.

## Alternatives considered

- **Colour picking.** Exact to the pixel without any geometry, but each query is a GPU round trip (table), Canvas 2D cannot do it (antialiasing blends ids), and it is one more implementation per backend.
- **A layer as an Angular component.** A provider plus a plain renderer object keeps templates, hydration and change detection out of the extension.
- **Paint colours in the scene.** Then the primitives would have to resolve CSS.
- **One DOM mirror element per canvas edge.** Brings back most of the DOM the layer removes.
