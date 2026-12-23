# Investigation: inside the xyflow engine

What was learned from reading `packages/system/src` and the three framework packages at commit `510a0c407862637b4ee4e8c43ef17174e770fce0` (2026-12-02), for the decision to build an engine of our own ([ADR-0011](../adr/0011-angular-native-engine.md)). Everything here was read in the source; nothing was executed. Where a number is given, it was read at that commit; the kernel's defaults table (WP-006) records each with file and line, and the differential tests check them.

The companion document [xyflow-investigation.md](xyflow-investigation.md) describes the public shape of xyflow. This one describes how it works inside, what we port, and what we replace.

## Size and shape

The engine is about five thousand lines in a handful of files.

| Part | Files | What it is |
|---|---|---|
| Pan and zoom | `xypanzoom/XYPanZoom.ts`, `eventhandler.ts`, `filter.ts`, `utils.ts` | A d3-zoom instance on the renderer element, a filter that decides which events it may take, and handlers for wheel and drag |
| Node drag | `xydrag/XYDrag.ts`, `utils.ts` | A d3-drag instance **per node**, with snapping, extents, multi-drag and auto-pan |
| Connections | `xyhandle/XYHandle.ts`, `utils.ts` | `onPointerDown` adds listeners to the document and tracks the closest handle; `isValidHandle` decides validity |
| Resize | `xyresizer/XYResizer.ts`, `utils.ts` | A d3-drag instance per resize control |
| Minimap | `xyminimap/index.ts` | A d3-zoom instance on the minimap SVG |
| Store helpers | `utils/store.ts`, `graph.ts`, `general.ts`, `dom.ts`, `subflows.ts` | Turning user nodes into internal nodes, measuring, bounds, intersections, viewport helpers |
| Edges | `utils/edges/*`, `utils/marker.ts`, `utils/connections.ts` | Path functions, end points, markers, `addEdge`, `reconnectEdge`, the connection lookup |
| Changes | `changes/*` | Change objects, changesets, selection and removal helpers |

Runtime dependencies: `d3-zoom`, `d3-drag`, `d3-selection`, `d3-interpolate`.

## How each part works, and where it goes

### Pan and zoom

- d3-zoom owns the transform. It stores it on the element, and the framework keeps the viewport in its store, so the two are synchronised in both directions (`syncViewport`, `setViewportConstrained`).
- `update()` receives every option and rebuilds the filter and the wheel handler when any of them changes.
- The **filter** is where most interaction conflicts are settled: nothing during a marquee; no pinch while a connection is in progress; no wheel inside the no-wheel class; no pan inside the no-pan class; the middle button may pan over nodes, edges and selections, which it recognises by class name.
- **Wheel as zoom:** the delta is `-deltaY * (deltaMode === 1 ? 0.05 : deltaMode ? 1 : 0.002)`, times 10 for a pinch on macOS. With `preventScrolling` off, the wheel is left to the page unless it is a pinch.
- **Wheel as pan** (`panOnScroll`): line deltas are multiplied by 20; outside macOS the shift key turns vertical into horizontal movement unless the mode is vertical; a pinch still zooms by `2^delta`; the end of the gesture is detected with a 150 ms timer.
- Transitions use d3's `interpolateZoom` (smooth) or a linear interpolation, with an ease function; a transition that is interrupted resolves its promise with `false`.
- Double-click zoom is d3-zoom's own handler, switched on and off.

**Here:** the viewport is one signal; nothing is stored on an element. Constraint, zoom-around-a-point, wheel normalisation and transitions are kernel functions (WP-025) used by the pan-zoom session (WP-030). Pan, wheel zoom, wheel pan, pinch and double-click zoom are separate gestures (WP-103), and the filter's rules become arbitration rules written down once (WP-016, WP-104). Transitions and the wheel-end timer run on the `FlowClock`.

### Node drag

- Each node component creates an `XYDrag` and with it a d3-drag instance and a d3 selection.
- A drag starts after `nodeDragThreshold`; the filter checks the no-drag class and the optional drag-handle selector with DOM queries.
- At the start it walks the node lookup to collect the drag items: the selected nodes, minus children whose parent is also dragged.
- On every move it computes positions with snapping (one shared snap offset when several nodes are dragged), the node extent, the parent extent and `expandParent`, and publishes them.
- Auto-pan is a `requestAnimationFrame` loop: `calcAutoPan(position, bounds, speed = 15, distance = 40)` gives a velocity that grows as the pointer approaches the edge.

**Here:** one node-drag gesture for all nodes (WP-111) on a pure drag session (WP-026). The session receives samples and geometry and returns position changes and auto-pan requests; it has no element and no timer. Snapping is the first drag modifier in a pipeline applications can extend. The whole drag is one live transaction.

### Connections

- `XYHandle.onPointerDown` adds `mousemove`, `mouseup`, `touchmove` and `touchend` listeners to the document and runs its own auto-pan loop.
- On every move, `getClosestHandle` walks **every node** to find those within the connection radius plus 250, then their handles; equal distances prefer the handle of the opposite type.
- Validity is decided by `isValidHandle`: it finds the handle element with `querySelector` on a composed `data-id`, falls back to `elementFromPoint`, and reads `connectable` and `connectableend` from the element's **class names**.
- Strict mode needs a source and a target; loose mode needs only two different handles.
- A second touch does not end a connection.
- Click-to-connect lives in each framework's handle component, not in the engine.

**Here:** handles register typed descriptors (WP-125); nothing is read from the DOM. The connect session (WP-027) is pure; the closest handle comes from the spatial service (WP-106). Drag-connect, click-connect and reconnect are three gestures on that one session (WP-130, WP-131). Validation is a guard that can inject.

### Resize and minimap

- `XYResizer` is a d3-drag per control. It computes the new size and position from the control's direction, `minWidth`/`maxWidth`/`minHeight`/`maxHeight`, `keepAspectRatio`, snapping, the parent extent and the extent of children, and corrects child positions when the origin moves.
- `XYMinimap` is a d3-zoom on the minimap: dragging pans the main viewport scaled by the minimap's view scale; the wheel zooms by `2^(delta * zoomStep)`.

**Here:** a pure resize session (WP-029) and the `afResizeControl` primitive (WP-204); minimap pan and zoom are gestures, and the minimap's geometry is kernel code (WP-203).

### Store helpers

- `adoptUserNodes` rebuilds the internal node lookup and the parent lookup from the user's array, computes absolute positions and z-indexes (a selected node is raised by 1000 unless the z-index mode is manual), and returns the set of ids it changed. React publishes that set to per-id subscribers; Svelte calls it inside a derived value.
- `updateNodeInternals` measures in the DOM: it finds `.xyflow__viewport`, reads its computed transform to get the zoom, reads `offsetWidth` and `offsetHeight` of each node and finds handles with `querySelectorAll('.source')` and `querySelectorAll('.target')`.
- `updateConnectionLookup` rebuilds the map from node and handle to connections.

**Here:** there is no adoption step. Each node is a signal; its geometry is a `computed` that depends on its own inputs and its parent's geometry (WP-021, WP-101). Edge end points are a `computed` per edge (WP-023, WP-102). Indexes are maintained by the write path. Measurement goes through one batched measurer that knows the zoom from the viewport signal and the handles from the registry (WP-105).

## What each framework re-implements

The engine does not contain these; each framework package has its own copy, and the copies differ:

| Logic | React | Svelte | Vue |
|---|---|---|---|
| The marquee and what it selects | `container/Pane` | `container/Pane` | `container/Pane` |
| Key handling | `useKeyPress`, `useGlobalKeyHandler` | its own key handling | its own composables |
| Click selection rules for nodes and edges | node and edge wrappers | node and edge wrappers | node and edge wrappers |
| Keyboard movement of nodes | `useMoveSelectedNodes` | in the store | in a composable |
| The delete flow | `deleteElements` in the instance hook | in the store | in the store |
| Fit view and viewport helpers | `useViewportHelper`, store | store | store and composables |
| Click-to-connect | `Handle` | `Handle` | `useHandle` |

This is why the plan has a kernel session for selection (WP-028) and puts movement, deletion and fit view in the runtime: in xyflow they are framework code, here they are shared and tested once.

## Where the three frameworks disagree

Read at the pin. React Flow is our reference where they differ.

| Topic | React | Svelte | Vue |
|---|---|---|---|
| Default selection mode of the marquee | full | partial | full |
| Who adds the edge on connect | the flow, only when uncontrolled | the flow, always, after `onbeforeconnect` | the application |
| Reconnect anchors | shown only when `onReconnect` is passed | a separate `EdgeReconnectAnchor` component | from options |
| Pan to a focused node | uses the relative position | | uses the absolute position |
| A second `fitView` during a fit transition | shares the promise of the last fit | shares it | interrupts the first |
| Portals | React portals | moves DOM nodes | Vue teleport |
| Injecting the flow where it is provided | not needed | not needed | the store is passed explicitly, because `inject` cannot see a component's own `provide` |

One more finding worth knowing: the shared aria-label configuration stores the two node descriptions under swapped keys (the key named `default` holds the text without the arrow-key hint, the key named `keyboardDisabled` holds the text with it), and React reads them swapped back. A port that copies the table without the compensation announces the wrong sentence. The story for messages (WP-150) states which text is shown when.

## What this means for an Angular design

| In the engine | Problem for Angular | Design answer |
|---|---|---|
| The DOM is the database: flags in class names, parts found by selector, `elementFromPoint` | Not typed, not available on the server, breaks in shadow DOM, forces the upstream class names on every application | A typed registry of elements and handles; class names are output only ([ADR-0014](../adr/0014-input-pipeline-and-gestures.md)) |
| State in two places (d3 transform and store) | Two-way synchronisation with flags; controlled viewports drift | The viewport is one signal ([ADR-0013](../adr/0013-entity-signal-store.md)) |
| Behaviour objects rebuilt when an option changes | Effects that re-create listeners; work on every input change | Options are signals read when a sample arrives |
| One d3-drag per node; document listeners per connection | Listener count grows with the graph; clean-up per node | One input pipeline per flow; pointer capture ([ADR-0014](../adr/0014-input-pipeline-and-gestures.md)) |
| Timers and `requestAnimationFrame` inside behaviours | Not controllable in tests, must not run on the server | A clock contract with browser, server and manual implementations |
| Lookups rebuilt, "changed ids" returned | Needs a republish step; writes inside derived state in Svelte | Per-entity signals and computeds; one writer ([ADR-0013](../adr/0013-entity-signal-store.md), [ADR-0015](../adr/0015-commands-transactions-interceptors.md)) |
| Full scans on pointer move | Cost grows with the graph | A spatial index kept by the write path |
| Callbacks passed per behaviour | No single place to veto, rewrite, undo or synchronise | Transactions, guards, interceptors and commands ([ADR-0015](../adr/0015-commands-transactions-interceptors.md)) |
| Shared logic copied into each framework package | Three behaviours to choose from | One kernel, tested against React Flow |

## What we keep exactly

- Every data type and field name, every option name and default, every error code and message.
- The geometry: path functions, end points, markers, clamping, extents, snapping, auto-pan velocity, viewport constraint and fit.
- For the kit only: the DOM structure, the class names and the `--xy-*` custom properties, so the upstream test suite and existing stylesheets apply.

Ported code carries a header naming the upstream file and commit; the upstream MIT notice and, where d3 algorithms are followed, the ISC notices ship in `NOTICE`.
