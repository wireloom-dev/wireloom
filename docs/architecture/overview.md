# Architecture overview

How the library is put together and why. The goal behind every choice: **everything xyflow can do, built the way Angular 22 wants code written, flexible in Angular's own terms, and split so that many people can build it at once.**

Names used here are defined in the [glossary](glossary.md). The contracts are frozen (WP-001); the measurements behind them are in [ADR-0019 to ADR-0032](../adr/README.md).

## Why this is not a wrapper

React Flow, Svelte Flow and Vue Flow are thin layers over one engine, `@xyflow/system`. That works because the three frameworks look alike: a component is a function, state lives in a store outside the framework, and the engine mutates DOM and store directly. Angular is built differently, and each difference is something the upstream engine cannot use:

| Angular has | The upstream engine instead |
|---|---|
| A fine-grained signal graph | Mutates lookup maps in place and returns "what changed" sets for the framework to republish |
| Hierarchical dependency injection | Receives a bag of callbacks and reads a global store |
| Directives and host directives: behaviour without a wrapper element | Needs a wrapper component per node and finds parts by CSS class |
| Server rendering and hydration that forbid moving DOM nodes | Moves nodes for portals and attaches d3 to elements |
| Zoneless change detection driven by signal writes | Schedules through d3 timers and `requestAnimationFrame` |

So the decision of the project owner (2026-12-23, [ADR-0011](../adr/0011-angular-native-engine.md)) is: **xyflow is the reference, not a dependency.** We read its source, port its behaviour and data shapes, run its test suite against our code, and compare our functions with its published packages in tests. Nothing we ship imports it, and nothing imports d3. What was learnt from reading the engine is in [xyflow-engine-internals.md](../research/xyflow-engine-internals.md).

## Principles

1. **Three layers.** A pure TypeScript kernel, headless Angular primitives, and an xyflow-compatible kit built only from the public API of the primitives ([ADR-0012](../adr/0012-three-layers.md)).
2. **The signal graph is the dependency graph of the diagram.** One signal per entity; geometry and edge end points are derived per entity. A moving node invalidates that node and its edges, nothing else ([ADR-0013](../adr/0013-entity-signal-store.md)). One effect per flow writes the elements of what has changed ([ADR-0032](../adr/0032-one-writer-per-flow.md)).
3. **One input pipeline, pluggable gestures.** A flow listens in one place. Interactions are gestures that compete for a pointer by declared rules; a new interaction is a provider ([ADR-0014](../adr/0014-input-pipeline-and-gestures.md)).
4. **One write path.** Every change is a transaction that passes guards and interceptors, is offered to the application, is applied, and leaves its inverse. Everything a user can do is a named command ([ADR-0015](../adr/0015-commands-transactions-interceptors.md)).
5. **Two authoring modes on one runtime.** Pass arrays like xyflow, or write nodes and edges in your own template with directives ([ADR-0016](../adr/0016-two-authoring-modes.md)).
6. **Signals are the only state.** No zone.js, no `NgZone`, no decorators for inputs, outputs or queries ([ADR-0002](../adr/0002-signals-only-zoneless.md)).
7. **The server can render it.** Everything visible in the first paint is computed from signals by the same code that runs in the browser ([ADR-0008](../adr/0008-server-rendering.md)).
8. **Contracts between parts.** Features meet in abstract classes and tokens, never in each other's implementation. That is what makes directories independently ownable ([ADR-0009](../adr/0009-contract-first-parallel-work.md)).
9. **An agent is a user.** Every action is a self-describing command; one catalogue validates and runs what an agent asks for as an undoable transaction, and a thin adapter per protocol offers it: WebMCP, AG-UI, A2UI ([ADR-0017](../adr/0017-agent-tools.md)).
10. **Parity is proven, not claimed.** The upstream test suite, differential tests against the upstream functions, and a conformance suite against a live React Flow page are the referees.

## Packages

| Package | Layer | Contents | Milestone |
|---|---|---|---|
| `@wireloom/kernel` | kernel | Data types, geometry, graph, changes and transactions, edge paths, viewport math, spatial index, interaction sessions. No Angular, no DOM, no dependency | M1-M2 |
| `@wireloom/primitives` | primitives | The runtime (one scope of services per flow), the headless directives, the composition API, `primitives.css` | M1-M3 |
| `@wireloom/primitives/testing` | primitives | Sample driver, manual clock, harnesses for headless flows | M3 |
| `@wireloom/primitives/agent-code` | primitives | `withAgentCode()`: an agent writes JavaScript. An application without it has nothing that runs a text as code | M5 |
| `@wireloom/primitives/agent-tools` | primitives | `withAgentTools()`, `injectFlowTools()`, and what an agent is told about the built-in commands. An application without agents does not load it | M3 |
| `@wireloom/primitives/webmcp` | primitives | `withWebMcp()`: the tool catalogue of a flow registered with the browser; `/testing` has a fake model context | M3 |
| `@wireloom/core` | kit | `<wire-loom>`, built-in node and edge types, handle, panel, the upstream class names and `--xy-*` custom properties. **This is what applications install** | M0-M3 |
| `@wireloom/core/background`, `/controls`, `/minimap`, `/node-resizer`, `/node-toolbar`, `/edge-toolbar` | kit | Additional components as secondary entry points, so unused ones cost nothing | M3 |
| `@wireloom/core/agent-settings` | kit | `withAgentSettings()`, `injectAgentSettings()`: an agent sets up the canvas, with the three components it may add. An application without it does not load it | M5 |
| `@wireloom/core/testing` | kit | Component harnesses for application tests | M3 |
| `@wireloom/core/styles/*.css` | kit | `base.css` (required) and `style.css` (default theme) | M0 |
| `@wireloom/schematics` | tooling | `ng add`, generators | M4 |
| `@wireloom/plugins/*` | extension | History, clipboard, helper lines, drag-and-drop, export, persistence, forms, ports, grouping, lasso, context menu, editable edges, shapes, animation, spatial index, and the agent protocol adapters `ag-ui` and `a2ui` | M5 |
| `@wireloom/layout`, `/routing`, `/collab`, `/devtools`, `/elements` | extension | Larger extensions | M5 |
| `@wireloom/renderers/canvas`, `/webgl`, `@wireloom/compute` | extension | Optional rendering backends and WASM compute | M5 |

## Layers

Imports point downwards only. Siblings in one layer do not import each other; they meet in `contracts/` and `tokens/`.

```mermaid
flowchart TB
  EXT["Extensions<br/>plugins · layout · routing · renderers · compute · collab · devtools · elements"]
  KIT["@wireloom/core (kit)<br/>&lt;wire-loom&gt; · built-in nodes and edges · additional components · upstream classes"]
  PRIM["@wireloom/primitives<br/>headless directives · composition API<br/>runtime: state · input · commands · clock · measurement · spatial"]
  CON["primitives: contracts/ · tokens/ · types/"]
  KER["@wireloom/kernel<br/>model · geometry · graph · changes · edges · viewport · spatial · interaction sessions"]
  NG["@angular/core"]
  EXT --> KIT --> PRIM --> CON --> KER
  EXT --> PRIM
  PRIM --> NG
```

Enforced by lint and by API goldens:

- The kernel imports nothing: no Angular, no DOM type at run time, no package. Time and randomness are inputs.
- The kit and the extensions import the primitives **by package name only** and use nothing outside their public API. The kit is the first proof that the primitives are sufficient.
- Only the kit writes `angular-flow__*` classes. No library code decides behaviour from a class name, a data attribute or a selector query: parts are found through a typed registry.
- Nothing shipped imports `@xyflow/*` or d3. Only `tools/oracle` and the two reference applications (`apps/reference`, the React Flow build in `apps/bench`) may.

## Repository layout

```
packages/
  kernel/src/
    public-api.ts                 frozen
    lib/  model/ (frozen, WP-006)   geometry/  graph/  changes/  edges/  spatial/  viewport/  keys/
          minimap/  toolbars/
          interaction/  session/ (frozen protocol)  drag/  connect/  select/  resize/  panzoom/
  primitives/
    src/public-api.ts             frozen; re-exports directory barrels only
    src/lib/
      types/  tokens/  contracts/  flow/  utils/  testing-internal/        frozen by WP-001
      scope/  config/  diagnostics/                                        the flow scope and options
      state/   options  events  transactions  commands  nodes  edges  viewport
      input/  keyboard/  clock/  measure/  spatial/
      viewport/  pane/  node/  drag/  handle/  edge/  connection/  reconnect/  selection/
      deletion/  a11y/  fit-view/  intersections/  portal/  resize/  declarative/  api/
    styles/  testing/
  core/
    src/public-api.ts             frozen
    src/lib/
      flow/  types/                                                        frozen by WP-001
      viewport/  pane/  nodes/  edges/  handle/  connection-line/  reconnect/  selection/
      portals/  panel/  color-mode/  a11y/
    background/ controls/ minimap/ node-resizer/ node-toolbar/ edge-toolbar/ testing/
    styles/
  schematics/  plugins/  layout/  routing/  renderers/  compute/  collab/  devtools/  elements/
apps/
  examples/      generic test pages for the upstream suite + the example gallery
  reference/     the same pages built with React Flow, for the conformance suite
  ssr-fixture/   server rendering and hydration fixture
  bench/         benchmarks, with a React Flow reference build
  docs/          documentation site (server-rendered)
e2e/             parity/  conformance/  declarative/  ssr/  a11y/  bench/
upstream/        vendored upstream test suite, import shims and API snapshot (generated, read-only)
tools/           plan/  build/  lint/  styles/  examples/  upstream/  oracle/
spikes/          throwaway code from the wave 0 spikes
docs/            architecture/  standards/  research/  adr/  guides/
plan/            the development plan: manifest, work packages, epics and stories
```

Every leaf directory belongs to exactly one work package and has its own `index.ts` barrel. Which one is in each [work-package brief](../../plan/BOARD.md).

## The kernel

Pure functions and plain data. It can run in Node, in a worker, on the server and in a test without a DOM.

| Directory | Holds | Work package |
|---|---|---|
| `model/` | Upstream's data types with upstream's field names, the defaults table, error codes, the transaction types | WP-006 |
| `geometry/` | Rectangles, boxes, positions, clamping, coordinate conversion | WP-020 |
| `graph/` | Hierarchy, `resolveNodeGeometry`, z-order, incomers and outgoers, bounds, validation of the graph | WP-021 |
| `changes/` | Applying changes, building transactions, the inverse of a transaction, coalescing | WP-022 |
| `edges/` | `resolveEdgeEndpoints`, the path functions, markers, `addEdge`, `reconnectEdge` | WP-023 |
| `spatial/` | `SpatialIndex` with a linear reference and a grid default | WP-024 |
| `viewport/` | Transforms, constraints, fit, wheel normalisation, transitions as functions of time | WP-025 |
| `interaction/` | One pure state machine per interaction: drag, connect, select, resize, pan-zoom | WP-026 to WP-030 |

An **interaction session** takes samples, geometry and options as values and returns the next state and a list of effects: changes, a viewport, an auto-pan request, connection state, event descriptions. It has no listener, no timer and no element. This is where the behaviour of `XYDrag`, `XYHandle`, `XYResizer` and `XYPanZoom` is ported to, and it is why each one can be compared with upstream in a differential test.

## The runtime

One **scope** of services per flow, each behind an abstract class that is also its injection token. `provideFlowScope()` binds each contract to its default class; every default class exists from WP-001 as a stub at its final path, so the wiring file never changes.

**How a feature plugs in.** Every feature directory has a `provide.ts` with one function that returns the providers of the feature: its default classes, its gestures, commands and key bindings (`provideBuiltIn(token, value)`), its outputs and what it does when a flow starts. `scope/feature-providers.ts` lists these functions and is the only file that knows all of them. A work package changes the `provide.ts` it owns and nothing else; what an application registers for the same name comes later and wins. The kit does the same for its type registries.

| Contract | Owns | Implemented by |
|---|---|---|
| `FlowOptions` | Every option as a signal: input, then the nearest `withDefaults()`, then the defaults table | WP-100 |
| `FlowEvents` | One typed channel per output, plus `transaction` and `transactionFrame`; outputs and `injectFlowEvent()` are fed from here | WP-100 |
| `FlowTransactions` | The write path: `transact`, live transactions, guards, interceptors, apply, inverse | WP-100 |
| `FlowDiagnostics` | Error codes, development checks, the debug log | WP-100 |
| `NodesState`, `EdgesState` | The entity stores | WP-101, WP-102 |
| `ViewportState` | The viewport signal and the container size | WP-103 |
| `InputPipeline`, `ElementRegistry`, `InteractionState` | Listeners, targets, the gesture arbiter, the active gesture | WP-104 |
| `FlowClock`, `FlowMeasurer` | Frames and timers; node sizes and handle bounds, read in one batch per frame | WP-105 |
| `FlowWriter` | Writes the elements of the nodes and edges that have changed, in one pass per flow | |
| `SpatialService` | Indexes kept in step with the stores; visible ids and queries | WP-106 |
| `FlowCommands`, `Keymap` | Named commands, key bindings, key state | WP-107 |
| `HandleRegistry` | Handle descriptors by node, type and id | WP-125 |
| `ConnectionState` | The connection in progress | WP-130 |
| `SelectionState` | Selected node and edge ids | WP-140 |
| `FlowDeletion` | `deleteElements`: what goes with what, the guard, one transaction | WP-150 |
| `FlowAnnouncer` | What is spoken to assistive technology | WP-150 |
| `FitViewController` | Fit view, initially and on demand | WP-160 |
| `NodeIntersections` | Which nodes overlap a node or a rectangle | WP-160 |
| `DirectiveSources` | Nodes and edges defined by `wlNode` and `wlEdge` in a template | WP-190 |
| `PortalRegistry` | Templates rendered in another layer | WP-121 |
| `EdgeLayer` | The renderer seam for edges | WP-120 (SVG), WP-421, WP-422 |
| `FlowTools` | The tool catalogue for agents and `call()`; empty unless `withAgentTools()` is provided | WP-195 |

### Entity signals

There is no central lookup map that every part reads. Each entity has its own signals, and derived values are `computed` per entity:

| Signal | Changes when |
|---|---|
| `ids` | A node is added, removed or reordered |
| `node(id)` | That node's user data changes |
| `geometry(id)` | That node's position, size, origin or one of its ancestors changes |
| `handles(id)` | That node's handles are measured or declared again |
| `endpoints(edgeId)` | The geometry or handles of the edge's source or target change |
| `connections(nodeId, filter)` | An edge of that node is added, removed or reconnected |
| `selectedIds` of the nodes and of the edges | The selection changes |
| `visibleNodeIds`, `visibleEdgeIds` | The viewport or the spatial index changes, with `onlyRenderVisibleElements` |

Rules that follow from how Angular schedules signals:

- **One view per node and per edge.** A component view shares one reactive consumer with its `@for` and `@if` bodies, so the loop that renders nodes is not a reactivity boundary; the node's own view is.
- **No effect per node or edge.** The states note which ids have changed, and `FlowWriter` writes their elements from one effect. What an application reads itself, `injectNodeContext()` for instance, is a signal, made when somebody reads it.
- **No signal writes inside `computed` and none while a template executes.** The transaction is the only writer of entity state. Reads are consistent on the next line: `setNodes(x); getInternalNode(id)` needs no flush.
- **Equality is deliberate.** Geometry and end points are immutable values with structural equality, so a recomputation that yields the same value refreshes nothing.
- **Measured values are runtime state**, keyed by id. A new node object with the same id keeps its measurement; the application's array is never mutated.

Upstream's `InternalNode` exists as a read-only view assembled on demand for API parity (`getInternalNode`, `injectInternalNode`). Nothing mutates it.

## From a pointer move to pixels

```mermaid
sequenceDiagram
  participant U as Pointer
  participant I as InputPipeline
  participant G as Node-drag gesture
  participant K as Kernel drag session
  participant T as FlowTransactions
  participant A as Application
  participant N as NodesState
  participant V as Node view + connected edge views
  U->>I: pointermove (one listener set per flow)
  I->>I: make a PointerSample, resolve the target in the ElementRegistry
  I->>G: move(sample), because this gesture owns the pointer
  G->>K: move(state, sample, geometry, options)
  K-->>G: next state + effects (position changes, auto-pan request)
  G->>T: frame of the live transaction
  T->>T: interceptors
  T->>A: (nodeChanges) with a changeset the handler may rewrite
  T->>N: apply
  N->>V: geometry(id) of the moved nodes, endpoints(id) of their edges
  V->>V: these views re-execute, nothing else does
```

The sample is applied synchronously inside the event handler. On pointer up the live transaction commits once, with its inverse: one undo step for the whole drag.

## Input and gestures

- **One listener set per flow**, on the flow's root element, attached after the first render in the browser: Pointer Events, a non-passive wheel listener, click, double click, context menu. The number of listeners does not depend on the number of nodes. A running gesture uses pointer capture, not document listeners. Keys come from a shared, reference-counted source.
- **Samples.** Native events become `PointerSample`, `WheelSample` and `KeySample`: positions in client, container and flow coordinates, buttons, modifiers, pointer kind, time from the clock, and the target.
- **Targets come from the `ElementRegistry`.** Every part registers its element with a typed target (node, handle, edge, pane, resize control, ...). Boundaries (`wlNoDrag`, `wlNoPan`, `wlNoWheel`, `wlNoKey`, and the xyflow class names for compatibility) are found by walking the composed path once.
- **Gestures compete.** A `FlowGesture` answers `recognize(sample, context)` with nothing, a claim, or a pending claim with a threshold. The arbiter gives each pointer to at most one gesture, by priority and declared coexistence. Every conflict rule is written down once ([ADR-0025](../adr/0025-input-rules.md)) and tested once.
- **Built in:** pane pan, wheel zoom, wheel pan, pinch, double-click zoom, node drag, selection drag, marquee, connect, click-connect, reconnect, resize, minimap pan and zoom. Each is registered through the same provider an application uses, and can be replaced or removed with `withGestures()`; resize and the minimap's come with their first part, so a flow without one does not pay for them.

## Writes, commands and guards

```mermaid
flowchart LR
  S["Gesture · command · instance method · plugin"] --> G["Guards<br/>canConnect · beforeConnect · beforeReconnect · beforeDelete"]
  G --> I["Interceptors<br/>(changes, next) => next(changes)"]
  I --> O["(nodeChanges) · (edgeChanges)<br/>the application may rewrite"]
  O --> A["Apply by state mode"]
  A --> C["Committed transaction<br/>changes + inverse + meta"]
  C --> E["Event hub: outputs, injectFlowEvent, plugins"]
```

- A **transaction** is plain data: changes plus meta (`origin`: `user`, `api`, `remote`, `history`, `agent`, `derived`; a label; the gesture; whether it is live). `flow.transact(fn, meta)` groups several writes into one.
- A **command** is a named action with `execute` and `canExecute`: `viewport.zoomIn`, `selection.delete`, `connection.cancel`, ... Keys, toolbar buttons, menus and plugins run the same command. The `Keymap` binds key chords to commands; upstream's key options (`deleteKeyCode` and the others) are bindings in it.
- There is **no implicit batching** of programmatic calls. Ten `setNodes` calls are ten transactions unless they are wrapped in `transact`. This is a documented [deviation](public-api.md#deviations-from-upstream).

## Agents

An AI agent is a third kind of user, next to the pointer and the keyboard, and it comes in through the same door ([ADR-0017](../adr/0017-agent-tools.md)).

```mermaid
flowchart LR
  W["WebMCP<br/>the agent of the browser"] --> T
  G["AG-UI<br/>the agent of the application"] --> T
  U["A2UI<br/>agent-made interface"] --> T
  T["FlowTools<br/>catalogue · validate · confirm · project"] --> C["Commands"]
  C --> P["The write path<br/>one transaction, origin agent"]
```

- **A command describes itself.** With a description, an input schema and three statements (`readOnly`, `consequential`, `untrustedContent`) a command is a **tool**. Every built-in command is one, and `graph.*` commands read and edit nodes and edges. A plugin or application command becomes a tool the same way.
- **`FlowTools` is the only way in.** A call is validated against the schema by the kernel, checked with `canExecute`, confirmed by the application when it is consequential, run as one transaction with the origin `agent`, and answered with plain data. Guards, interceptors, state modes and undo need no special case.
- **Nothing is exposed by default.** `withAgentTools({ expose, project, confirm, prefix })` switches the catalogue on and decides which commands are in it and which fields of a node an agent may see.
- **Adapters are thin.** `withWebMcp()` from `@wireloom/primitives/webmcp` registers the catalogue with the browser and is part of 1.0. `@wireloom/plugins/ag-ui` serves it to an AG-UI agent, shares the diagram as state and shows a running agent on a diagram. `@wireloom/plugins/a2ui` is a catalog with a `Flow` component, so an agent can answer with a diagram. None of them contains flow logic.
- **The pure half is in the kernel**: the data model as JSON Schema, the validator and `describeFlow`, the compact description an agent reads. It runs on a server and in a worker.

WebMCP is a draft that still changes, and Angular's own WebMCP functions are experimental. Everything that names either is one file, and the adapter does nothing on the server and in a browser without WebMCP. The facts are in [agent-interfaces.md](../research/agent-interfaces.md).

## State modes

| Binding | Who owns the array | What the flow does on a change |
|---|---|---|
| `[(nodes)]="nodes"` | Shared | Emits `(nodeChanges)`, applies the changeset, writes the new array back |
| `[nodes]="nodes()"` | The flow, seeded by the parent | Emits, applies locally; the parent's value replaces it when the parent's reference changes |
| `[defaultNodes]="initial"` | The flow | Emits, applies locally; never re-seeded |
| `[nodes]="nodes()" controlled` | The application | Emits only; the application applies the changeset and passes the result back |

Angular offers no way to detect whether an output has a listener, so the mode is never inferred ([ADR-0006](../adr/0006-state-modes.md)). Edges and the viewport follow the same table.

## Two authoring modes

Data-driven, the xyflow way. Custom types are components or templates:

```html
<wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView (connect)="onConnect($event)">
  <ng-template wlNodeType="task" let-node>
    <app-task-card [task]="node.data" />
    <wl-handle type="source" position="right" />
  </ng-template>
  <wl-background /> <wl-controls /> <wl-minimap />
</wire-loom>
```

Declarative, the Angular way. The template is the diagram; there is no node array and no type map:

```html
<div wlFlow (connect)="link($event)">
  <div wlPane></div>
  <div wlViewport>
    <svg wlEdgeLayer>
      @for (link of links(); track link.id) {
        <svg:g wlEdge [id]="link.id" [source]="link.from" [target]="link.to" #edge="wlEdge">
          <svg:path [attr.d]="edge.path()" class="link" />
        </svg:g>
      }
    </svg>
    @for (task of tasks(); track task.id) {
      <app-task-card wlNode [id]="task.id" [(position)]="task.position" [task]="task">
        <span wlHandle type="source" position="right"></span>
      </app-task-card>
    }
  </div>
</div>
```

Both feed the same entity stores through **sources**: the array source reconciles an array; a directive source defines one entity from the inputs and models of `wlNode` or `wlEdge`. One id has exactly one source. The two modes can be mixed in one flow. `wlNode` works as a host directive, so a component can be a node by declaration.

## Rendering

### The kit shell

The template of `<wire-loom>` is fixed by WP-001 and composes primitives; each part belongs to one work package. The kit adds the upstream class names, nothing else.

```
<wire-loom>                         wlFlow as host directive · class "angular-flow" · colour mode
  renderer                 (WP-103)   div[wlKitRenderer] · class angular-flow__renderer
    pane                   (WP-140)   div[wlKitPane] · wlPane · class angular-flow__pane
      viewport             (WP-103)   div[wlKitViewport] · wlViewport · class angular-flow__viewport xyflow__viewport
        outlet: viewport-back   (WP-121)
        edges              (WP-120)   div[wlKitEdges] · wlEdgeLayer · one <svg> per edge + marker definitions
        connection line    (WP-130)   svg[wlKitConnectionLine] · wlConnectionLine, while connecting
        outlet: edge-labels     (WP-121)
        nodes              (WP-110)   div[wlKitNodes] · one div[wlKitNode] with wlNode's behaviour per node
        outlet: viewport-front  (WP-121)
      nodes-selection box  (WP-140)   div[wlKitNodesSelection] · wlNodesSelection, with a multi-selection
      marquee rectangle    (WP-140)   div[wlKitSelectionBox] · wlSelectionBox, during a marquee
    outlet: root           (WP-121)   display: contents
  projected content: background, controls, minimap, panels, node and edge templates
  accessibility descriptions and live region (WP-150)
```

Internal structural components use attribute selectors on native elements so the DOM matches upstream class for class; public components use `wl-` element selectors.

### Custom node types

- **Component:** `[nodeTypes]="{ task: TaskNode }"`. The node renderer creates it through a `ViewContainerRef` and binds only the inputs the component declares.
- **Template:** `<ng-template wlNodeType="task" let-node>` inside the flow.
- **Declarative mode:** no type map at all; any element or component with `wlNode` is a node.

In all three the node's reactive state is available from `injectNodeContext()`, so a node component needs no inputs.

A template of a type is part of the view it is written in, so all nodes of the type run again when that component does, for example because it binds `[(nodes)]`. A component as a type runs again only for its own node. The same is true for edge types; [ADR-0028](../adr/0028-refresh-of-custom-views.md) has the measurements and what to do about it.

### Custom edge types

Edges live in SVG, and Angular creates dynamic hosts in the HTML namespace unless told otherwise. The rules:

- A custom edge component has a `g[...]` selector and is created through a container anchored on an `<ng-container>` directly inside the edge's `<svg>`.
- Root elements of an edge template carry the `svg:` prefix (`<svg:path>`, `<svg:g wlBaseEdge>`); descendants inherit it.
- In development mode the edge renderer checks namespaces after render and explains the fix.
- An edge type can also be just a function: `withEdgePaths({ orthogonal: fn })` registers an `EdgePathFn` and the built-in edge draws it.

### Portals

Edge labels, toolbars and viewport portals render in a different layer than where they are declared. Upstream moves DOM nodes; Angular hydration forbids that. Here `*wlPortal` registers its `TemplateRef` in the `PortalRegistry` of the flow and an outlet in the target layer stamps it with the declaring injector. No node is ever moved, and node or edge context is still injectable inside the portal ([ADR-0005](../adr/0005-portals.md)). Entries are only ever appended, so what a flow declares in its first render must be the same on the server and in the browser ([ADR-0020](../adr/0020-portal-registry.md)). On the server a portal also moves a script of Angular behind the application, without which projected content does not hydrate ([angular-issue-projected-content.md](angular-issue-projected-content.md)).

### The renderer seam

The edge renderer delegates to an `EdgeLayer`. The default is SVG. Canvas 2D and WebGL layers are separate packages enabled with one provider; custom edges stay in SVG (hybrid). WASM is used for compute, not for drawing. Details: [beyond-parity.md](beyond-parity.md#rendering-backends), [ADR-0007](../adr/0007-renderer-seam.md), [ADR-0023](../adr/0023-edge-layer.md).

## Server rendering and hydration

```mermaid
flowchart LR
  subgraph Server
    S1[inputs or directives] --> S2[entity signals] --> S3[geometry from width, height and declared handles]
    S3 --> S4[fit view if the container size is known] --> S5[HTML: positioned nodes, edge paths, viewport transform]
  end
  subgraph Browser
    B1[hydrate: reuse every element] --> B2[after first render: attach the input pipeline, start the measurer]
    B2 --> B3[measure nodes and handles in one batch] --> B4[geometry updates, unmeasured nodes are revealed] --> B5["(init)"]
  end
  S5 --> B1
```

The server runs the same kernel functions and the same signals as the browser; there is no separate "server path". What differs is that the `ServerClock` never ticks and the input pipeline and the measurer never attach.

Guarantees, each with a test in WP-301:

- With `width`, `height` and node sizes (`width`/`height` or `initialWidth`/`initialHeight`) the server HTML shows the complete, fitted graph; with `handles` on the nodes it includes the edges.
- Nodes whose size is unknown are rendered hidden and revealed after measurement, so nothing jumps.
- Hydration reuses every element: no hydration error, no layout shift.
- No browser global is touched during server render, nothing is attached and nothing is scheduled. `afterNextRender` and `afterRenderEffect` do not run on the server, so nothing that must appear in the server HTML depends on them.
- Ids are deterministic per flow, so two flows on one page and server and client output agree.

## Zoneless operation

- An input sample writes signals inside its handler; Angular's scheduler picks the change up. No `NgZone.run`, no `runOutsideAngular`.
- Work driven by time (transitions, auto-pan, inertia, batched measurement) runs on the `FlowClock`. A `ManualClock` makes it deterministic in tests; the `ServerClock` makes it inert on the server.
- Asynchronous work that the server should wait for registers with `PendingTasks`.
- Applications that mutate plain fields in custom nodes will not see updates. That is how zoneless Angular works; the documentation and a development-mode hint say so.

## Extension seams

Everything below is public API, and the kit and the built-in behaviour use the same seams.

| Seam | For |
|---|---|
| `provideWireloom(...features)` at application, route or component level | Composing everything below; a child level adds to or overrides its parent |
| `withDefaults()` | House defaults for options |
| `withGestures()`, `provideFlowGesture()` | New interactions; replacing or removing built-in ones |
| `withCommands()`, `provideFlowCommand()`, `withKeymap()` | Actions and shortcuts |
| `withGuards()`, `[isValidConnection]`, `[beforeConnect]`, `[beforeReconnect]`, `[beforeDelete]` | Allowing, vetoing or rewriting user actions, with `inject()` available |
| `withChangeInterceptors()`, `injectChangeInterceptor()` | Seeing and rewriting every transaction: rules, history, collaboration |
| `withDragModifiers()`, `withResizeModifiers()` | Snapping, guides, constraints while dragging and resizing |
| `withEdgePaths()` | Edge types as path functions; routing |
| `provideNodeTypes()` | Node types a plugin brings; `[nodeTypes]` and `wlNodeType` win over them |
| `withIdFactory()`, `withMessages()`, `withClock()`, `withSpatialIndex()` | Ids, labels and announcements, time, query acceleration |
| `[nodeTypes]`, `[edgeTypes]`, `wlNodeType`, `wlEdgeType`, `wlConnectionLine`, `wlMiniMapNode` | Custom rendering in the data-driven mode |
| The headless directives, `hostDirectives` | Custom rendering in the declarative mode; a design-system flavour of the kit |
| `provideNodeBehavior()`, `provideEdgeBehavior()`, `provideFlowBehavior()` | Code that runs in the injection context of every node, edge or flow |
| `*wlPortal`, the `PortalRegistry` | Extra layers |
| `EdgeLayer` | Rendering backends |
| `injectFlowEvent()`, the `transaction` channel | Observing what happened |
| Tool metadata on a command, `withAgentTools()`, `injectFlowTools()` | Letting agents call an action; serving the catalogue to another protocol |

WP-170 proves the seams by writing an undo plugin with public API only; WP-400 re-checks them before the extension work starts.

## How parity is proven

| Referee | What it compares | Where |
|---|---|---|
| The upstream Playwright suite, vendored and run unmodified with `FRAMEWORK=angular` | DOM, classes and behaviour of the kit against the tests upstream runs on React, Svelte and Vue | `upstream/`, `e2e/parity`, WP-003, WP-310 |
| Differential tests | Each kernel function against the same function of the pinned upstream package, over generated input | `tools/oracle`, `*.oracle.spec.ts`, WP-005 |
| The conformance suite | One scripted interaction replayed against a React Flow page and an Angular page | `apps/reference`, `e2e/conformance`, WP-304 |

Where React Flow, Svelte Flow and Vue Flow disagree, React Flow is the reference. Deliberate differences are [listed](public-api.md#deviations-from-upstream) and each has an ADR.
