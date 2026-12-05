# Architecture overview

How the library is put together and why. The design goal behind every choice: **the same behaviour as xyflow, expressed the way Angular 22 wants code written, split so that many people can build it at once.**

Items marked *(spike)* are design intent that a wave 0 spike confirms before WP-001 freezes them.

## Principles

1. **Reuse the engine.** Pan/zoom, drag, connections, resizing, minimap interaction, edge geometry and graph utilities come from `@xyflow/system`, pinned exactly ([ADR-0001](../adr/0001-build-on-xyflow-system.md)). This library is the Angular layer: state, rendering, API.
2. **Signals are the only state.** No zone.js, no `NgZone`, no decorators for inputs, outputs or queries ([ADR-0002](../adr/0002-signals-only-zoneless.md)).
3. **The server can render it.** Everything visible in the first paint is computed from signals; the browser-only engine attaches after hydration ([ADR-0008](../adr/0008-server-rendering.md)).
4. **Contracts between parts.** Features talk through abstract services and tokens, never through each other's implementation. That is what makes the directories independently ownable ([ADR-0009](../adr/0009-contract-first-parallel-work.md)).
5. **Everything is replaceable.** Node types, edge types, the connection line, the edge renderer, the spatial index and behaviours are all injected.

## Packages

| Package | Contents | Milestone |
|---|---|---|
| `@angular-flow/core` | The flow component, node and edge rendering, handles, selection, keyboard, the composition API | M0-M3 |
| `@angular-flow/core/background`, `/controls`, `/minimap`, `/node-resizer`, `/node-toolbar`, `/edge-toolbar` | Additional components as secondary entry points, so unused ones cost nothing | M3 |
| `@angular-flow/core/testing` | Harnesses and helpers for application tests | M3 |
| `@angular-flow/core/styles/*.css` | `base.css` (required) and `style.css` (default theme) | M0 |
| `@angular-flow/plugins/*` | History, clipboard, helper lines, drag-and-drop, export, persistence, forms, ports, grouping, lasso, context menu, editable edges, shapes, animation, spatial index | M5 |
| `@angular-flow/layout`, `/routing`, `/collab`, `/devtools`, `/elements` | Larger extensions | M5 |
| `@angular-flow/renderers/canvas`, `/webgl`, `@angular-flow/compute` | Optional rendering backends and WASM compute | M5 |

## Repository layout

```
packages/
  core/
    src/public-api.ts            re-exports directory barrels only (frozen)
    src/lib/
      types/  tokens/  contracts/  utils/  testing-internal/      frozen by WP-001
      store/        kernel  nodes  edges  viewport  connection  selection  delete  fit-view  intersections
      container/    flow (frozen)  zoom-pane  pane  viewport  node-renderer  edge-renderer
      components/   node-wrapper  nodes  edge-wrapper  edges  handle  connection-line  selection
                    edge-label  edge-reconnect  viewport-portal  panel  attribution  a11y  provider
      behaviors/    drag  pan-zoom  connect  keyboard  node-measure  interaction-classes
      templates/    node  edge  connection-line
      inject/       store  nodes  edges  viewport  node-context  edge-context  connection  selection  keyboard  flow
      instance/  portal/  render/svg-edge-layer/  config/  diagnostics/
    background/ controls/ minimap/ node-resizer/ node-toolbar/ edge-toolbar/ testing/
    styles/
  schematics/  plugins/  layout/  routing/  renderers/  compute/  collab/  devtools/  elements/
apps/
  examples/      generic test pages for the upstream suite + the example gallery (CSR)
  ssr-fixture/   server rendering and hydration fixture
  bench/         benchmarks, with a React Flow reference build
  docs/          documentation site (SSR)
e2e/             parity/  ssr/  a11y/  bench/
upstream/        vendored upstream test suite and API snapshot (read-only)
tools/           plan/  build/  lint/  styles/  examples/  upstream/
spikes/          throwaway code from wave 0 spikes
docs/            architecture/  standards/  research/  adr/  guides/
plan/            the development plan
```

Every leaf directory under `store`, `container`, `components`, `behaviors`, `templates` and `inject` belongs to exactly one work package and has its own `index.ts` barrel.

## Layers

Imports only point downwards. Siblings in the same layer do not import each other; they meet in `contracts/`.

```mermaid
flowchart TB
  EP["Secondary entry points<br/>background · controls · minimap · resizer · toolbars · testing"]
  CT["container/ · components/<br/>flow shell, renderers, wrappers, handle, selection"]
  BH["behaviors/ · inject/ · instance/ · portal/ · render/"]
  ST["store/<br/>default implementations of the contracts"]
  CO["contracts/ · tokens/"]
  TY["types/ · utils/"]
  SYS["@xyflow/system (pinned)"]
  NG["@angular/core"]
  EP --> CT --> BH --> ST --> CO --> TY --> SYS
  TY --> NG
```

Enforced by lint: entry points use only the public API of core; nothing but `store/` and the five engine integrations (`behaviors/pan-zoom`, `behaviors/drag`, `behaviors/connect`, the resizer and the minimap) may import engine classes; nobody imports d3.

## The store

React Flow 13 has six stores and a pub/sub keyed by element id. The Angular equivalent is a set of services provided per flow, each behind an abstract contract ([ADR-0003](../adr/0003-store-services-and-keyed-signals.md)):

| Contract | Holds | Implemented by |
|---|---|---|
| `FlowOptions` | Every option as a signal: input, then application default, then upstream default | WP-100 |
| `FlowEvents` | Typed hub behind every output; `injectFlowEvent()` | WP-100 |
| `ChangeDispatcher` | Batches changes into changesets, runs middlewares, emits, applies by mode | WP-100 |
| `NodesState` | User nodes, internal node lookup, parent lookup, per-node signals, visible ids | WP-101 |
| `EdgesState` | User edges, edge and connection lookups, per-edge signals, markers | WP-102 |
| `ViewportState` | Viewport, container size, pan/zoom instance | WP-103 |
| `ConnectionState` | The connection in progress | WP-130 |
| `SelectionState` | Selected ids, marquee rectangle | WP-140 |
| `KeyboardState` | Pressed keys and activation keys | WP-150 |
| `DragController`, `DeleteController`, `FitViewController` | Commands that span several states | WP-111, WP-150, WP-160 |

`provideFlowStore()` binds each contract to its default class. Every default class exists from WP-001 as a stub at its final path, so the wiring file never changes.

### Keyed reactivity *(spike WP-012)*

The engine's helpers return the set of ids they touched (`adoptUserNodes` returns `updatedNodes`, `updateConnectionLookup` returns `updatedEdges`). The node and edge states publish those sets into per-id signals. A node wrapper reads `nodes.internalNode(id)`; when another node moves, nothing it read has changed, so its view is not re-executed.

Rules that follow from how Angular schedules signals:

- **One component per node and per edge.** A component view shares one reactive consumer with its `@for` and `@if` bodies, so the renderer's loop is not a reactivity boundary; the wrapper component is.
- **No signal writes inside `computed`.** Adoption runs as an explicit step of the dispatcher, with a synchronous `ensureAdopted()` so `setNodes(x); getInternalNode(id)` is consistent.
- **Equality is deliberate.** A computed that re-evaluates to an equal value does not refresh templates; position and dimension signals use structural equality.

## From a pointer move to pixels

```mermaid
sequenceDiagram
  participant U as Pointer
  participant E as XYDrag (engine)
  participant D as ChangeDispatcher
  participant A as Application
  participant N as NodesState
  participant W as NodeWrapper(id)
  participant G as EdgeWrapper (connected)
  U->>E: pointermove
  E->>D: position changes for dragged nodes
  D->>A: (nodeChanges) with a mutable changeset
  A-->>D: may rewrite or veto
  D->>N: apply by mode, then adopt
  N->>W: per-node signal of the moved ids
  N->>G: per-edge signal of connected edges
  W->>W: one view re-executes, transform updates
  G->>G: path recomputed
```

Nothing else on the page runs: no ancestor, no sibling node, no unrelated edge.

## State modes

| Binding | Who owns the array | What the flow does on a change |
|---|---|---|
| `[(nodes)]="nodes"` | Shared | Emits `(nodeChanges)`, applies the changeset, writes the new array back |
| `[nodes]="nodes()"` | The flow, seeded by the parent | Emits, applies locally; the parent's value replaces it when the parent's reference changes |
| `[defaultNodes]="initial"` | The flow | Emits, applies locally; never re-seeded |
| `[nodes]="nodes()" controlled` | The application | Emits only; the application applies the changeset and passes the result back |

Angular offers no way to detect whether an output has a listener, so the mode is never inferred ([ADR-0006](../adr/0006-state-modes.md)). Edges and the viewport follow the same table.

## Rendering

### The frozen shell

The root component's template is fixed by WP-001 and composes components that each belong to one work package:

```
<angular-flow>                        class "angular-flow", colour-mode class, role, test id
  zoom pane        (WP-103)           class angular-flow__renderer
    pane           (WP-140)           class angular-flow__pane
      viewport     (WP-103)           class angular-flow__viewport xyflow__viewport
        portal outlet: viewport-back   (WP-121)
        edge renderer                  (WP-120)   one <svg> per edge + marker definitions
        portal outlet: edge-labels     (WP-121)
        connection line                (WP-130)
        node renderer                  (WP-110)   one wrapper component per node
        portal outlet: viewport-front  (WP-121)
      user selection rectangle         (WP-140)
    nodes-selection box                (WP-140)
  attribution (WP-180) · a11y descriptions (WP-150) · portal outlet: root (WP-121)
  projected content: background, controls, minimap, panels, node and edge templates
```

Internal structural components use attribute selectors on native elements so the DOM matches upstream class for class; public components use `af-` element selectors.

### Custom node types *(spike WP-010)*

Two mechanisms, both typed:

- **Component:** `[nodeTypes]="{ task: TaskNode }"`. The wrapper creates it through its `ViewContainerRef` and binds only the inputs the component declares (discovered with `reflectComponentType`).
- **Template:** `<ng-template afNodeType="task" let-node>` inside the flow.

Either way the node's reactive props are available from `injectNodeContext()`, so a node component needs no inputs at all.

### Custom edge types *(spike WP-010)*

Edges live in SVG, and Angular creates dynamic hosts in the HTML namespace unless told otherwise. The rules:

- A custom edge component has a `g[...]` selector and is created through a container anchored on an `<ng-container>` directly inside the edge's `<svg>`.
- Root elements of an edge template carry the `svg:` prefix (`<svg:path>`, `<svg:g afBaseEdge>`); descendants inherit it.
- In dev mode the edge wrapper checks namespaces after render and explains the fix.

### Portals *(spike WP-011)*

Edge labels, toolbars and viewport portals render in a different layer than where they are declared. Upstream moves DOM nodes; Angular hydration forbids that. Here a structural directive registers its `TemplateRef` in a flow-scoped registry and an outlet in the target layer stamps it with the declaring injector. No node is ever moved, and node or edge context is still injectable inside the portal ([ADR-0005](../adr/0005-portals.md)).

### The renderer seam *(spike WP-014)*

The edge renderer delegates to an `EdgeLayer`. The default is SVG. Canvas 2D and WebGL layers are separate packages enabled with one provider; custom edges stay in SVG (hybrid). WASM is used for compute, not for drawing. Details: [beyond-parity.md](beyond-parity.md#rendering-backends), [ADR-0007](../adr/0007-renderer-seam.md).

## Server rendering and hydration

```mermaid
flowchart LR
  subgraph Server
    S1[inputs] --> S2[store: signals only] --> S3[adopt nodes using width, height, handles]
    S3 --> S4[initial fit view if container size is known] --> S5[HTML: positioned nodes, edge paths, viewport transform]
  end
  subgraph Browser
    B1[hydrate: reuse every element] --> B2[afterNextRender: create pan/zoom, drag, observers]
    B2 --> B3[measure nodes and handles] --> B4[update internals, reveal unmeasured nodes] --> B5["(init)"]
  end
  S5 --> B1
```

Guarantees, each with a test in WP-301:

- With `width`, `height` and node sizes (`width`/`height` or `initialWidth`/`initialHeight`) the server HTML shows the complete, fitted graph; with `handles` on the nodes it includes the edges.
- Nodes whose size is unknown are rendered hidden and revealed after measurement, so nothing jumps.
- Hydration reuses every element: no hydration error, no layout shift.
- No browser global is touched during server render. `afterNextRender` and `afterRenderEffect` do not run on the server, so nothing that must appear in the server HTML may depend on them.
- Ids are deterministic per flow, so two flows on one page and server/client output agree.

## Zoneless operation

- Engine callbacks (drag, zoom, connect) write signals; Angular's scheduler picks the change up. No `NgZone.run`, no `runOutsideAngular`.
- High-frequency input is not throttled by the library by default; the WP-012 spike decides whether pointer-driven writes are coalesced per animation frame.
- Asynchronous work that the server should wait for registers with `PendingTasks`.
- Applications that mutate plain fields in custom nodes will not see updates. That is how zoneless Angular works; the documentation and a dev-mode hint say so.

## Extension seams

| Seam | For |
|---|---|
| `[nodeTypes]`, `[edgeTypes]`, `afNodeType`, `afEdgeType`, `afConnectionLine`, `afMiniMapNode` | Custom rendering |
| `(nodeChanges)`, `(edgeChanges)`, change middlewares | Intercepting and rewriting state changes (history, validation, collaboration) |
| `[beforeConnect]`, `[beforeReconnect]`, `[beforeDelete]`, `[isValidConnection]` | Vetoing or rewriting user actions |
| `provideNodeBehavior`, `provideEdgeBehavior`, `provideFlowBehavior` | Functions run in the injection context of every node, edge or flow: add behaviour without patching core |
| `*afPortal`, the portal registry | Extra layers |
| `EdgeLayer`, `SpatialIndex` tokens | Rendering backends and query acceleration |
| A directive on `<angular-flow>` | Flow-level plugins: inject the flow, subscribe to events, provide behaviours |
| `provideAngularFlowDefaults()` | Application-wide defaults |

WP-170 proves the seams by writing an undo plugin with public API only; WP-400 re-checks them before the extension work starts.
