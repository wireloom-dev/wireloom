# ADR-0007: A renderer seam; GPU for drawing, WASM for compute

Status: Accepted, amended by [ADR-0023](0023-edge-layer.md) (WP-014) · Date: 2026-12-05

## Context

xyflow renders nodes as HTML elements and edges as SVG paths. That is correct for an editor whose nodes are arbitrary application UI, and it scales to a few thousand elements. The repository owner asked for optional WebGL and WASM paths for larger graphs.

Where the time goes at scale, in order ([beyond-parity.md](../architecture/beyond-parity.md#rendering-backends)): painting tens of thousands of SVG edges on every pan or zoom; the weight of DOM nodes when everything is visible at low zoom; linear scans for "what is in view, under the pointer, inside the marquee"; layout and routing algorithms on the main thread.

Two facts shape the answer:

- WASM cannot draw faster than the browser. DOM, SVG, Canvas and WebGL are native already and are reached from WASM through JavaScript.
- Custom nodes and custom edges are Angular components. Re-implementing them on a GPU would remove the flexibility the library exists to provide.

Retrofitting a second renderer into a code base that assumed SVG everywhere is expensive; a seam is cheap if it is there from the first line.

## Decision

Two seams, frozen by WP-001:

| Seam | Default | Optional implementations |
|---|---|---|
| `EdgeLayer` (a runtime contract of the primitives): draws the edges it accepts. It does not answer hit tests; `SpatialService.edgesAt` does, for every layer | SVG, one `<svg>` per edge | Canvas 2D (WP-421), WebGL2 (WP-422) |
| `SpatialIndex` (a kernel interface, [ADR-0011](0011-angular-native-engine.md)): rectangle, point and nearest queries | A uniform grid; a linear scan is the reference | R-trees and a hierarchical grid (WP-420) |

The Canvas and WebGL packages may add a level of detail for nodes (a cheap proxy below a zoom threshold); that stays inside those packages and needs no contract in the primitives.

Rules:

- A backend is enabled with a provider. Templates do not change.
- **Hybrid.** An edge with a custom component or template always renders in the SVG layer, above the GPU layer.
- **Nodes stay DOM** whenever they are large enough to interact with. Proxies are drawn only below a zoom threshold.
- **The server always renders SVG.** Another layer takes over after hydration.
- **Accessibility does not regress.** Edges drawn on a canvas are reached through one labelled tab stop and a cursor; the edge under it becomes a real, focused SVG element.
- **WASM is for compute**, in `@wireloom/compute` (WP-423): layout steps, orthogonal routing, bulk spatial queries. Each kernel runs in a worker, has a JavaScript fallback that agrees within a stated tolerance, and ships only if it measures at least twice as fast as the fallback including the boundary cost.
- Every optional backend is a separate package. Core gains no dependency and no bytes from them.

## Consequences

- The default experience is unchanged and identical to upstream DOM, which the parity suite requires.
- Core carries a small indirection in the edge renderer and in every query that could use an index.
- The hit-testing path has two implementations (DOM events for SVG, index lookups for canvas) that must agree; a shared test suite covers both.
- Performance claims come from the benchmark harness (WP-302), not from this document.

## Settled by the spike

The surface of `EdgeLayer`, the hand-over after hydration and the hybrid rules are in [ADR-0023](0023-edge-layer.md). SVG serves up to about 1,000 edges, Canvas 2D from there to about 20,000, WebGL2 above. A level of detail for nodes needs no contract. An OffscreenCanvas worker and WebGPU are possible behind the same contract and not planned.

## Alternatives considered

- **Render everything in WebGL.** Fast, but custom nodes become impossible or second-class, and accessibility and server rendering are lost.
- **No seam now, add one later.** Every feature written against SVG directly would need rework.
- **WASM rendering.** No gain for the reason above.
- **Only virtualise** (`onlyRenderVisibleElements`, which core has for parity). Helps when zoomed in, not when the whole graph is visible.
