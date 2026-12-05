# Beyond parity

What this library offers that xyflow does not ship in its open-source packages. Everything here is optional: a separate package or entry point, built only with the public API of core, and free for applications that do not import it.

The work is wave 6 of the plan. It can start once the composition API (WP-170) is merged and WP-400 has registered the packages and confirmed the extension seams are sufficient.

## Angular-native advantages (in core)

These are not extra packages; they come from building for Angular 22 specifically.

| | Why it matters |
|---|---|
| Server rendering with hydration, incremental hydration and event replay | A graph that is visible and clickable before JavaScript loads; React Flow's server story stops at static output |
| Signals end to end | Per-node and per-edge updates without selectors, memoisation or equality helpers in application code |
| Template-declared node and edge types | Small custom nodes without a component file |
| Inject functions that accept signals | `injectNode(selectedId)` follows the signal |
| Directive composition | Any behaviour (`afNoDrag`, drag handle, handle) can be composed into your own components with `hostDirectives` |
| `before*` hooks on every user action | Veto or rewrite connect, reconnect and delete, sync or async |
| A testing entry point | Harnesses for application tests |
| Schematics | `ng add`, generators for flows, nodes and edges |

## Plugins

| Package | What it adds | Work package |
|---|---|---|
| `plugins/history` | Undo and redo with transactions (one drag is one step) | WP-401 |
| `plugins/clipboard` | Copy, cut, paste, duplicate, across flows | WP-402 |
| `plugins/helper-lines` | Alignment guides and snapping to other nodes | WP-403 |
| `layout` | Layered, tree and force layout behind one contract; workers; animated transitions | WP-404 |
| `routing` | Obstacle-avoiding orthogonal edges, parallel-edge separation, crossing bridges | WP-405 |
| `plugins/dnd` | Palette drag and drop, including touch and keyboard | WP-406 |
| `plugins/export`, `plugins/persistence` | PNG and SVG export, a server-side image recipe, versioned snapshots with migrations and storage adapters | WP-407 |
| `collab` | Real-time collaboration on Yjs with remote cursors and selections | WP-408 |
| `devtools` | Inspector, change log, render counters, frame-time overlay | WP-409 |
| `plugins/forms`, `plugins/ports` | Signal Forms and Reactive Forms binding for node data; typed ports with compatibility rules | WP-410 |
| `plugins/grouping` | Group and ungroup, drag into groups, expand and collapse | WP-411 |
| `plugins/lasso` | Lasso selection and freehand annotations | WP-412 |
| `plugins/context-menu` | Accessible context menus | WP-413 |
| `elements` | The flow as a custom element for non-Angular hosts | WP-414 |
| `plugins/editable-edges` | Edges with draggable control points | WP-415 |
| `plugins/shapes` | Shape, annotation and note nodes | WP-416 |
| `plugins/animation` | Animated layout transitions and edge animations | WP-417 |

Most of these correspond to features xyflow sells as Pro examples or that top its discussion board ([prior-art.md](../research/prior-art.md#what-xyflow-users-ask-for)). They are implemented from the described behaviour, not from that code.

## Rendering backends

The question this section answers: **can WebGL or WASM make it faster, optionally?** Yes, with a clear division of labour.

### Where the time goes

An xyflow-style editor renders nodes as HTML elements and edges as SVG paths. That is the right default: nodes are arbitrary application UI (forms, charts, buttons) and must be real DOM, and SVG edges are crisp, styleable and accessible. It scales comfortably to a few thousand elements. Beyond that the costs are, in order:

1. **Edges.** Tens of thousands of SVG paths are expensive to style, lay out and paint, and every pan or zoom repaints all visible ones.
2. **Nodes.** DOM nodes are heavy; only virtualisation (render what is visible) helps, and at low zoom everything is visible.
3. **Queries.** "Which elements are in view / under the pointer / inside the marquee / near this node" is a linear scan by default.
4. **Algorithms.** Layout and edge routing are super-linear and block the main thread.

Each has a different remedy. None of them is "render everything with WebGL".

### The seam

Core defines three contracts, frozen by WP-001 after the WP-014 spike:

| Contract | Default | Optional implementations |
|---|---|---|
| `EdgeLayer`: draws the edges the store says are visible, and answers hit tests | SVG, one `<svg>` per edge | Canvas 2D (WP-421), WebGL2 (WP-422) |
| `NodeLayer` level of detail: decides per node between full DOM and a cheap proxy | Always DOM | Sprites below a zoom threshold (WP-421, WP-422) |
| `SpatialIndex`: answers rectangle and point queries | Linear scan | Uniform grid, packed R-tree (WP-420) |

Enabling a backend is one provider and no template change:

```ts
providers: [provideSpatialIndex(), provideWebglEdgeLayer({ fallback: 'canvas' })]
```

### What each backend is for

| Backend | Use it when | Notes |
|---|---|---|
| SVG (default) | Up to a few thousand edges | Full styling, custom edge components, accessible, server-rendered |
| Canvas 2D | Roughly 5k to 30k edges | Built-in edge types, markers and labels drawn on one canvas; hit testing through the spatial index |
| WebGL2 | Beyond that | Instanced, GPU-tessellated curves; dashes and animation in the shader; node sprites at low zoom; falls back to canvas or SVG |
| WebGPU, OffscreenCanvas in a worker | If the spike shows a win | Stretch goals inside WP-422 |

The thresholds are placeholders until the WP-014 spike and the WP-302 benchmark produce numbers; the packages document measured crossover points, not guesses.

**Hybrid by design.** An edge with a custom component or template stays in the SVG layer, on top of the GPU layer. Applications keep full flexibility for the edges that need it and get speed for the thousands that do not.

**Nodes stay DOM where it matters.** The GPU node layer only draws proxies (a rectangle, a cached label) for nodes too small to interact with at the current zoom, and hands back to real DOM as the user zooms in. Custom node components are never re-implemented in WebGL.

**Server rendering is unaffected.** The server always emits SVG. A canvas or WebGL layer takes over after hydration.

**Accessibility is preserved.** Edges drawn on a canvas keep an accessible, focusable mirror so keyboard and screen-reader users lose nothing (risk R17).

### Where WASM fits

WASM does not make drawing faster: the browser's DOM, SVG, Canvas and WebGL are already native code, and calling them from WASM goes through JavaScript anyway. WASM helps where JavaScript itself is the bottleneck: tight numeric loops over large arrays, off the main thread.

`@angular-flow/compute` (WP-423) ships such kernels, loaded on demand in a worker:

| Kernel | Used by |
|---|---|
| Layered and force layout steps | `layout` |
| Orthogonal obstacle-avoiding routing | `routing` |
| Bulk spatial queries and bounds | `plugins/spatial-index`, the renderers |

Rules: every kernel has a JavaScript fallback with identical results; a kernel ships only if it measures at least twice as fast as the fallback at realistic sizes, boundary cost included; the package works where WASM is unavailable; SharedArrayBuffer is an optional fast path because it requires cross-origin isolation headers.

### The far end

WP-424 is a research spike into graphs of a hundred thousand nodes and more: GPU-drawn nodes, DOM only for what is being edited, and the store in a worker. It produces a decision, not a feature.

## Candidates for core after 1.0

Requests from the xyflow issue tracker that are small and belong in core rather than a plugin. They are not scheduled; they become work packages when prioritised (decision D6).

- A configurable zoom step for buttons and keyboard.
- Trackpad-friendly panning presets.
- A configurable, predictable focus order for keyboard navigation.
- Absolute positioning for child nodes of a sub-flow.
- The middle-button pan from inside a selection rectangle that React Flow has and the others do not.
