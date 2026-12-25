# Beyond parity

What this library offers that xyflow does not ship in its open-source packages. Everything in the package tables is optional: a separate package or entry point, built only with the public API of `@wireloom/kernel`, `@wireloom/primitives` and `@wireloom/core`, and free for applications that do not import it.

The packages are wave 7 of the plan. The work can start once the composition API (WP-170) is merged and WP-400 has registered the packages and confirmed the extension seams are sufficient.

## What the design itself adds (no extra package)

These are not plugins. They come from building an Angular-native engine instead of wrapping the upstream one ([overview.md](overview.md)).

| | Why it matters |
|---|---|
| A declarative authoring mode | The template is the diagram: `wlNode`, `wlEdge` and `wlHandle` on your own components, with two-way bindings. No node array, no type map |
| Headless primitives | The whole behaviour without the look. A design system can ship its own flavour of the kit |
| Gestures as providers | A lasso, drag-to-create or a custom pan is a class registered with `provideFlowGesture()`; built-in gestures can be replaced or removed |
| Commands and a keymap | Everything a user can do has a name; keys, buttons, menus and tests run the same code, with `canExecute` for disabled states |
| Transactions with inverses | One drag is one step; undo, collaboration and audit need no diffing |
| Guards and interceptors with dependency injection | Veto or rewrite connect, reconnect and delete, sync or async, from a service |
| Options through the injector tree | House defaults for an application, a route or one component with `provideWireloom()` |
| Signals end to end | Per-node and per-edge updates without selectors, memoisation or equality helpers in application code |
| Server rendering with hydration | The same code path on the server: positioned nodes, edge paths and a fitted viewport in the first HTML |
| A pure kernel | Geometry, paths, layout input and hit tests run in Node, in a worker or in WASM, and are testable without a DOM |
| One listener set per flow, spatial queries by default | Cost that follows what changes, not the size of the graph |
| No d3, no upstream runtime | Smaller bundles; nothing schedules outside Angular's control |
| A testing entry point and schematics | Harnesses, a sample driver and a manual clock for application tests; `ng add` and generators |
| Agents as first-class users | Every command describes itself, so it is a tool an AI agent can call: validated input, the same guards as a gesture, one undoable transaction marked as made by an agent. `withAgentTools()` switches it on, and `withWebMcp()` registers the tools with the browser. See [Agents](#agents) |

## Plugins

Each plugin is built on a seam the library itself uses, which is the test of the design: if a plugin needed a private hook, the seam would be wrong. `packages/plugins/src/seams` has a test for each, and [Writing a plugin](../guides/plugins/writing-a-plugin.md) shows them one by one.

| Package | What it adds | Built on | Work package |
|---|---|---|---|
| `plugins/history` | Undo and redo; one drag is one step | Committed transactions and their inverses; commands | WP-401 |
| `plugins/clipboard` | Copy, cut, paste, duplicate, across flows | Commands, transactions | WP-402 |
| `plugins/helper-lines` | Alignment guides and snapping to other nodes | A drag modifier, a portal | WP-403 |
| `layout` | Layered, tree and force layout behind one contract; workers; animated transitions | Kernel data in, transactions out | WP-404 |
| `routing` | Obstacle-avoiding orthogonal edges, parallel-edge separation, crossing bridges | A change interceptor that writes `pathOptions.points`, an edge path function that draws them | WP-405 |
| `plugins/dnd` | Palette drag and drop, including touch and keyboard | Directives, transactions | WP-406 |
| `plugins/export`, `plugins/persistence` | PNG and SVG export, a server-side image recipe, versioned snapshots with migrations and storage adapters | The flow instance | WP-407 |
| `collab` | Real-time collaboration with remote cursors and selections | Interceptors, transactions with the origin `remote` | WP-408 |
| `devtools` | Inspector, transaction log, update counters, frame-time overlay | The runtime contracts, the event hub | WP-409 |
| `plugins/forms`, `plugins/ports` | Forms binding for node data; typed ports with compatibility rules | The `canConnect` guard | WP-410 |
| `plugins/grouping` | Group and ungroup, drag into groups, expand and collapse | Commands, transactions | WP-411 |
| `plugins/lasso` | Lasso selection and freehand annotations | A gesture that replaces the marquee | WP-412 |
| `plugins/context-menu` | Accessible context menus | Events, commands | WP-413 |
| `elements` | The flow as a custom element for non-Angular hosts | The kit | WP-414 |
| `plugins/editable-edges` | Edges with draggable control points | A gesture, `pathOptions.points`, an edge path function | WP-415 |
| `plugins/shapes` | Shape, annotation and note nodes | Node types | WP-416 |
| `plugins/animation` | Animated layout transitions and edge animations | The clock, transactions | WP-417 |
| `plugins/ag-ui` | The flow for an AG-UI agent: its tools, the diagram as shared state, a running agent shown on a diagram | `FlowTools`, transactions, the event hub | WP-418 |
| `plugins/a2ui` | A flow as an A2UI catalog component, so an agent can answer with an interactive diagram | The kit, `FlowTools` | WP-419 |

Most of these correspond to features xyflow sells as Pro examples or that top its discussion board ([prior-art.md](../research/prior-art.md#what-xyflow-users-ask-for)). They are implemented from the described behaviour, not from that code: the Pro examples are not MIT and are neither read nor ported.

## Agents

A node editor is hard for an AI agent to use through the screen and easy to use through functions. The library treats an agent as a user: it calls the same commands a key or a button runs, through one catalogue that validates, confirms and records what it does ([ADR-0017](../adr/0017-agent-tools.md), [agent-interfaces.md](../research/agent-interfaces.md)).

| Protocol | What it is | What the library does with it | Where |
|---|---|---|---|
| **WebMCP** | A draft web standard: a page registers tools for the agent of the browser | Registers the tools of a flow while the flow exists. Nothing on the server, nothing where the browser lacks it | `@wireloom/primitives/webmcp`, part of 1.0 (WP-196) |
| **AG-UI** | An event protocol between an application and its own agent | Gives the agent the tools of the flow, shares the diagram as state (snapshots and JSON Patch deltas become transactions), and turns run and step events into signals so a workflow diagram can show a running agent | `plugins/ag-ui` (WP-418) |
| **A2UI** | A format in which an agent describes interface from a catalog of components | Adds a `Flow` component to the catalog: an agent answers with an interactive diagram, built from node types the application registered, whose nodes may hold other catalog components | `plugins/a2ui` (WP-419) |

What is deliberately not planned: a chat panel, a model client or a transport (the application or its agent framework has those); tools that are on without the application asking; a way for an agent to do what the application locked for people; and the declarative, form-based half of WebMCP, which is about HTML forms and already works for a form inside a node.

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

Two seams, frozen by WP-001 ([ADR-0023](../adr/0023-edge-layer.md)):

| Seam | Default | Optional implementations |
|---|---|---|
| `EdgeLayer` (a runtime contract): draws the edges it accepts. What is under the pointer is answered by `SpatialService`, the same way for every layer | SVG, one `<svg>` per edge | Canvas 2D (WP-421), WebGL2 (WP-422) |
| `SpatialIndex` (a kernel interface): answers rectangle, point and nearest queries | A uniform grid; a linear scan is the reference | Packed R-tree, dynamic R-tree, hierarchical grid (WP-420) |

The Canvas and WebGL packages add an optional level of detail for nodes on top: below a zoom threshold a node is drawn as a cheap proxy and its DOM is hidden.

Enabling a backend is one provider and no template change:

```ts
providers: [provideWireloom(withSpatialIndex(packedRTree)), provideWebglEdgeLayer()]
```

Both renderers draw from the kernel's path functions, so an edge has the same geometry in SVG, on a canvas and on the GPU.

### What each backend is for

| Backend | Use it when | Notes |
|---|---|---|
| SVG (default) | Up to about 1,000 edges | Full styling, custom edge components, accessible, server-rendered |
| Canvas 2D | About 1,000 to 20,000 edges | Built-in edge types, markers and labels drawn on one canvas; hit testing through the spatial index |
| WebGL2 | Above about 20,000 edges | Instanced, GPU-tessellated curves; dashes and animation in the shader; labels and small nodes as on the canvas; falls back to canvas or SVG |
| WebGPU, OffscreenCanvas in a worker | Not planned | Possible behind the same contract; the spike found no gain that pays for them now |

The thresholds were measured by WP-014 on one machine (2,000 nodes, the whole graph in view). The WP-302 benchmark repeats them, and the packages document measured crossover points, not guesses.

**Hybrid by design.** An edge with a custom component or template stays in the SVG layer, on top of the GPU layer. Applications keep full flexibility for the edges that need it and get speed for the thousands that do not.

**Nodes stay DOM where it matters.** The GPU node layer only draws proxies (a rectangle, a cached label) for nodes too small to interact with at the current zoom, and hands back to real DOM as the user zooms in. Custom node components are never re-implemented in WebGL.

**Server rendering is unaffected.** The server always emits SVG. A canvas or WebGL layer takes over after hydration.

**Accessibility is preserved.** Edges drawn on a canvas keep an accessible, focusable mirror so keyboard and screen-reader users lose nothing (risk R17).

### Where WASM fits

WASM does not make drawing faster: the browser's DOM, SVG, Canvas and WebGL are already native code, and calling them from WASM goes through JavaScript anyway. WASM helps where JavaScript itself is the bottleneck: tight numeric loops over large arrays, off the main thread.

The kernel makes this possible. Its functions take plain data and return plain data, with no Angular and no DOM, so the same function can run on the main thread, in a worker or be replaced by a WASM kernel whose results agree within a stated tolerance.

`@wireloom/compute` (WP-423) ships one kernel, loaded on demand in a worker: a whole force layout, with the same results to the last bit as the same algorithm in JavaScript. It is 2.1 to 2.9 times as fast as that in Chromium and Firefox, and 1.7 to 1.8 times in WebKit.

Not in WebAssembly, after a measurement ([report](../../plan/reports/WP-423.md)): orthogonal routing, where most of the gain comes from typed arrays; layered layout, which spends its time in maps of strings; and a SharedArrayBuffer path, which saves less than 0.1 ms of a layout.

Spatial queries and bounds stay in JavaScript: copying the data costs more than WASM saves ([ADR-0023](../adr/0023-edge-layer.md)).

Rules: every kernel has a JavaScript fallback whose results agree within a stated tolerance; a kernel ships only if it measures at least twice as fast as the fallback at realistic sizes, boundary cost included; the package works where WASM is unavailable.

### The far end

WP-424 is a research spike into graphs of a hundred thousand nodes and more: GPU-drawn nodes, DOM only for what is being edited, and the kernel and entity state in a worker. It produces a decision, not a feature.

## Candidates for core after 1.0

Requests from the xyflow issue tracker that are small and belong in core rather than a plugin. They are not scheduled; they become work packages when prioritised (decision D6).

- A configurable zoom step for buttons and keyboard.
- Trackpad-friendly panning presets.
- A configurable, predictable focus order for keyboard navigation.
- Absolute positioning for child nodes of a sub-flow.
