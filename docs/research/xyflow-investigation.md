# Investigation: how xyflow is built

What was learned from reading the xyflow monorepo at commit `510a0c407862637b4ee4e8c43ef17174e770fce0` (2026-12-02). Everything here was read in the source; nothing was executed. This is the factual basis for the architecture and the work-package split.

> **Read with decision D3 in mind.** This note was written when the plan was to build on `@xyflow/system`. On 2026-12-23 the owner decided on an Angular-native engine with no dependency on xyflow ([ADR-0011](../adr/0011-angular-native-engine.md)). The facts below still hold and are still the reference for behaviour; the conclusions that assumed a wrapper are marked. The deeper reading of the engine that the native design is based on is [xyflow-engine-internals.md](xyflow-engine-internals.md).

## The shape of the monorepo

| Package | Version | Role |
|---|---|---|
| `@xyflow/system` | 1.0.1 | Framework-neutral engine. No rendering. |
| `@xyflow/react` | 13.0.3 | React Flow |
| `@xyflow/svelte` | 2.0.3 | Svelte Flow |
| `@xyflow/vue` | 2.0.3 | Vue Flow (official since November 2026) |

Licence MIT, Copyright (c) 2019-2025 webkid GmbH. There is no Angular package and none is announced.

The important finding: **the three framework packages are thin**. Interaction, geometry and graph logic live in `@xyflow/system`; each framework package contributes a store, components, and glue that feeds DOM elements and callbacks into the engine. A wrapper would therefore be a fourth glue layer. The owner chose otherwise: the same behaviour is rebuilt as a pure kernel plus Angular primitives, because the glue is exactly where the three frameworks look alike and Angular does not (ADR-0011).

## What the engine provides

| Area | Exports | Used for |
|---|---|---|
| Pan and zoom | `XYPanZoom` (on d3-zoom) | Viewport transform, wheel, pinch, pan on scroll, extents, animated transitions |
| Node dragging | `XYDrag` (on d3-drag) | Drag threshold, snap grid, multi-node drag, extents, auto-pan |
| Connections | `XYHandle` | Drag and click connections, validation, connection radius, auto-pan |
| Resizing | `XYResizer` | Node resize handles and lines, aspect ratio, limits |
| Minimap | `XYMinimap` | Panning and zooming through the minimap |
| Edge geometry | `getBezierPath`, `getSmoothStepPath`, `getStraightPath`, `getEdgePosition`, `getEdgeCenter` | Path strings and label positions |
| Store helpers | `adoptUserNodes`, `updateNodeInternals`, `updateConnectionLookup`, `handleExpandParent`, `panBy`, `fitViewport` | Turning user nodes into internal nodes, measuring, lookups |
| Changes | `NodeChangeset`, `EdgeChangeset`, change creators, `getSelectionChanges`, `getElementsToRemove` | Describing and applying state changes |
| Graph utilities | `addEdge`, `reconnectEdge`, `getIncomers`, `getOutgoers`, `getConnectedEdges`, `getNodesBounds`, `getViewportForBounds` | Public helpers |
| Toolbars, markers | `getNodeToolbarTransform`, `getEdgeToolbarTransform`, `createMarkerIds` | Positioning and SVG marker definitions |
| Styles | `base.css`, `style.css`, `init.css`, `node-resizer.css`, `xy-theme.css` | Written with an `xy-flow` prefix and renamed per framework at build time |

Runtime dependencies of the engine: `d3-drag`, `d3-zoom`, `d3-selection`, `d3-interpolate`.

### Caveats that shape the plan

- The package describes itself as a shared layer for the three first-party libraries and "not intended for use with unrelated libraries". It has no API documentation and no stability promise for outsiders; it was `0.0.x` until 1.0.0 (2026-11-16), which contained breaking changes. First-party packages pin it exactly. This was one reason for decision D3; the package is now used only as a test oracle (`tools/oracle`).
- It reads `process.env.NODE_ENV` in four places (dev-only warnings). A browser bundle that included it would need that replaced at build time; this library does not include it.
- It is not DOM-free. `updateNodeInternals` queries `.xyflow__viewport` and calls `window.getComputedStyle`; the handle logic queries elements by class. None of that may run during server rendering.

## The DOM contract

The upstream engine finds elements by class name and data attribute. The kit (`@angular-flow/core`) writes exactly these classes and attributes, with `angular` as the `lib` part, because that is what lets the upstream tests run against it and what existing stylesheets target. Unlike upstream, no library code reads them: parts are found through registries ([ADR-0014](../adr/0014-input-pipeline-and-gestures.md)).

| Selector | Meaning |
|---|---|
| `.xyflow__viewport` | The transformed viewport element (framework-neutral name) |
| `.{lib}-flow__pane` | The pane |
| `.{lib}-flow__node`, `.{lib}-flow__edge` | Node and edge wrappers |
| `.{lib}-flow__handle[data-id="{flowId}-{nodeId}-{handleId}-{type}"]` | A handle; also `data-nodeid`, `data-handleid`, `data-handlepos` |
| `.source`, `.target`, `.connectable`, `.connectablestart`, `.connectableend` | Handle roles, read when measuring handle bounds |
| `.nodrag`, `.nopan`, `.nowheel`, `.nokey` | Opt-out markers (names configurable) |
| `.{lib}-flow__attribution` | Excluded from pane clicks |

Custom properties (`--xy-*`) and the theme are shared across frameworks. Colour mode in version 13 is CSS-only: `color-scheme` plus `light-dark()`, a page-level `data-theme`, and an optional `light`/`dark` class forced on the flow element.

## How each framework wraps the engine

### React Flow 13

- **Six stores** (options, viewport, connection, nodes, edges, selection) plus a **pub/sub keyed by element id**, so a component subscribes to one node or one edge and does not re-render when another changes. This replaced the single store of version 12.
- **Changesets.** Every internal mutation becomes a `NodeChangeset` or `EdgeChangeset`. In uncontrolled mode it is applied automatically; in controlled mode it is handed to `onNodesChange`, and the application applies it (`changeset.applyTo(nodes)`). `applyNodeChanges` is no longer exported.
- **Middlewares** (`experimental_useOnNodesChangeMiddleware`) can rewrite changes before they are applied.
- The connection is kept in screen coordinates and derived to flow coordinates on read.
- Edge labels and viewport portals use React portals.

### Svelte Flow 2

- One store class with `$derived` state; `adoptUserNodes` runs inside a derived computation.
- `bind:nodes` / `bind:edges`: the flow writes back, and adds the edge itself on connect. Hooks `onbeforeconnect`, `onbeforereconnect`, `onbeforedelete` let the app rewrite or veto.
- **Each edge is its own `<svg>` element** with its own z-index, which is how edges interleave with nodes.
- Server rendering: `getInitialViewport` computes the fitted viewport from `width`, `height` and node dimensions, and `hideOnSSR` hides what cannot be measured yet.
- Portals are implemented by moving DOM nodes with `appendChild` into targets `viewport-back`, `viewport-front`, `root`, `edge-labels`. **This is not compatible with Angular hydration** (risk R2).
- Extra components: `EdgeLabel`, `EdgeReconnectAnchor`.

### Vue Flow 2

- `v-model:nodes` is managed; a plain `:nodes` binding with `@nodes-change` is controlled.
- `useVueFlow()` returns an instance that also carries event hooks (`onNodeClick(fn)`), and slots named `node-<type>`, `edge-<type>`, `connection-line` define custom renderers in the template.
- A rich set of composables (`useNode`, `useEdge`, `useHandle`, `useDrag`, `useNodesData`, ...): the closest relative of what Angular calls a composition API here.

### What the Angular port takes from each

| From | Idea |
|---|---|
| React 13 | Six stores, keyed subscriptions, changesets and middlewares, the prop names |
| Svelte 2 | Two-way binding that writes back, `before*` hooks, one `<svg>` per edge, the server-side initial fit, `EdgeLabel` and `EdgeReconnectAnchor` |
| Vue 2 | Template-declared node and edge types, event subscription from child components, the breadth of composables |

## The shared test suite

`tests/playwright/e2e` holds one Playwright suite that runs against all three frameworks. A `FRAMEWORK` variable selects the class prefix, and every framework's example app exposes the same routes. This is the single most useful asset for a port: it is an executable definition of "behaves like xyflow".

| Spec | Covers | Route |
|---|---|---|
| `nodes.spec.ts` | Selection, dragging (incl. touch), keyboard move, deleting, connecting, hidden, classes, styles | `/tests/generic/nodes/general`, `.../auto-pan` |
| `edges.spec.ts` | Selection, classes, styles, hidden, animated, deleting, z-index, ARIA, interaction width, markers, sub-flow z-index, elevation with reconnect anchors | `/tests/generic/edges/general`, `.../reconnect` |
| `pane.spec.ts` | Pan, zoom, min and max zoom, auto-pan, pan on scroll, initial viewport, touch, marquee, activation keys | `/tests/generic/pane/*` |
| `viewport.spec.ts` | Animated transitions and their promises, repeated fit view | `/tests/generic/viewport/transitions` |
| `click-connect.spec.ts` | Click-to-connect and what cancels it | `/tests/generic/pane/click-connect*` |
| `parent-extent-autopan.spec.ts` | Auto-pan against a parent extent | `/tests/generic/nodes/parent-extent-autopan` |
| `intersection-origin.spec.ts` | Intersection helpers with a node origin | `/tests/generic/nodes/intersection-origin` |
| `node-toolbar.spec.ts` | Toolbar placement | `/tests/generic/node-toolbar/general` |
| `background.spec.ts` | Pattern offset and centring | `/examples/backgrounds` |
| `props.spec.ts` | Colour mode | `/examples/color-mode` |
| `reconnect-edge.spec.ts` | The `reconnectEdge` utility | none |
| `connection-hooks`, `nodes-data-hooks`, `measurement-race` | React-only regressions, skipped for other frameworks | mirrored as Angular unit tests |

The plan vendors this suite unchanged (WP-004), builds the routes it visits (WP-003), and assigns every test group to the work package that must make it pass. `tools/plan/validate.mjs --upstream` checks that every spec file is claimed and that every quoted test title really exists upstream.

Limits of the suite: it does not test server rendering, performance, accessibility beyond one announcement, or most additional components. Those get their own suites (WP-301, WP-302, WP-303).

## Examples

68 React examples, plus Vue-only and Svelte-only ones, each a small app exercising one feature. They are the second definition of parity and the raw material for the documentation. The plan assigns each of the 68 to exactly one work package (WP-003, WP-331 to WP-336); the validator fails if one is unassigned or assigned twice.

## Public surface, by the numbers

Verified against the source by `tools/plan/validate.mjs --upstream`:

- 121 props on the flow component
- 32 instance methods and properties (`useReactFlow`)
- 30 exported hooks
- 22 exported components, plus utilities, enums and the two changeset classes

All of them are rows in [plan/PARITY.md](../../plan/PARITY.md).
