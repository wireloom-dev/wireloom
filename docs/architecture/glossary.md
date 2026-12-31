# Glossary

The vocabulary of the project. Stories, work-package briefs, ADRs and code use these names and no others. A name that is missing here is either upstream's (then it keeps upstream's spelling) or it does not exist yet: propose it in an interface change request instead of inventing it in a story or a brief.

The decisions behind the names are in the ADRs: layers [0012](../adr/0012-three-layers.md), state [0013](../adr/0013-entity-signal-store.md), input [0014](../adr/0014-input-pipeline-and-gestures.md), writes [0015](../adr/0015-commands-transactions-interceptors.md), authoring modes [0016](../adr/0016-two-authoring-modes.md). The rules and measurements are in ADR-0019 to ADR-0028. Exact signatures are in the API goldens, `api/*.api.md`.

## Layers and packages

| Term | Package | What it is |
|---|---|---|
| **kernel** | `@wireloom/kernel` | Pure TypeScript: data types, geometry, graph algorithms, changes and transactions, edge paths, viewport math, the spatial index and the interaction sessions. No Angular, no DOM, no dependency, no clock. |
| **primitives** | `@wireloom/primitives` | The runtime (one set of services per flow), the headless directives and the composition API. No look, no xyflow class names. |
| **kit** | `@wireloom/core` | The xyflow-compatible component `<wire-loom>`, its built-in node and edge types, the additional components and the stylesheet. Built only from the public API of the primitives. This is what applications install. |
| **extension** | `@wireloom/plugins/*`, `layout`, `routing`, `renderers`, `compute`, `collab`, `devtools`, `elements` | Everything beyond parity, built on the public seams. |
| **upstream** | `xyflow/xyflow` at the pinned commit | The reference: behaviour, data shapes, test suite. Never a dependency. "The pin" is that commit. |

## The two authoring modes

| Term | Meaning |
|---|---|
| **data-driven mode** | The application passes arrays: `<wire-loom [(nodes)] [(edges)]>`. The xyflow way. |
| **declarative mode** | The application writes the nodes and edges in its own template with the headless directives: `<div wlFlow>` … `<app-card wlNode [id] [(position)]>`. |
| **source** | Where an entity is defined. The **array source** reconciles an array input into entities; a **directive source** defines one entity from the inputs and models of an `wlNode` or `wlEdge`. One id has exactly one source. |
| **state mode** (data-driven only) | **two-way** `[(nodes)]`: the flow writes back. **one-way** `[nodes]`: the flow keeps changes locally until the parent passes a new array. **default** `[defaultNodes]`: an initial value, never re-read. **controlled**: the flow only emits changesets and renders what the application sets. The mode is explicit; it is never inferred from whether an output has a listener. |

## Kernel

| Term | Meaning |
|---|---|
| **entity** | A node or an edge, identified by its id. |
| `Node`, `Edge`, `Connection`, `Viewport`, `XYPosition`, `Rect`, `CoordinateExtent`, … | Upstream's data types with upstream's field names, so data saved by React Flow type-checks unchanged. `className` is accepted as an alias of `class`. |
| `NodeGeometry` | The derived facts of one node as an immutable value: absolute position, size, bounds, z. Computed by `resolveNodeGeometry(node, parentGeometry, options)`. |
| `EdgeEndpoints` | Where an edge starts and ends, computed by `resolveEdgeEndpoints(edge, source, target, handles, connectionMode)`. |
| `InternalNode` | A read-only view with upstream's shape (`internals.positionAbsolute`, `internals.z`, `internals.handleBounds`, `measured`), assembled on demand for API parity. Nothing mutates it. |
| `HandleBounds`, `NodeHandle` | Measured handles and declared handles (upstream names). |
| **change** | One of upstream's change objects: add, remove, replace, position, dimensions, select. |
| `NodeChangeset`, `EdgeChangeset` | The object the `(nodeChanges)` and `(edgeChanges)` outputs carry: the changes of one transaction, which the handler may filter, rewrite and extend before they are applied. |
| **transaction** | A group of changes with **meta**: `origin` (`user`, `api`, `remote`, `history`, `agent`, `derived` for what a plugin computes from the state), a `label`, the `gesture` that produced it and whether it is `live`. Plain data. A new order of the elements is part of it (`nodeOrder`, `edgeOrder`, applied by `orderElements`), not a change. An update may remove fields (`unset`). |
| **live transaction** | A transaction that is still running: a drag, a resize, a marquee. It emits frames and commits once. |
| **committed transaction** | A finished transaction with its changes and its **inverse**: the changes that undo it. |
| **interaction session** | A pure state machine for one kind of interaction (drag, connect, select, resize, pan-zoom): `start`, `move`, `end`, `cancel`, `tick` take samples, geometry and options as values and return the next state and a list of **effects** (changes, a viewport, an auto-pan request, connection state, event descriptions). |
| **drag session** | `dragSession`, started with a `DragInput` (the pressed node, or `null` for the nodes-selection box). It takes `DragGeometry` and `DragOptions` and returns `DragEffect`s, among them the `DragSessionEvent`s. `moveNodes(nodeIds, delta, context)` is the same position pipeline without a pointer, with `MoveNodesGeometry` and `MoveNodesOptions`. |
| **connect session** | `connectSession`, started with a `ConnectInput` (`drag`, `click` or `reconnect`). A `ConnectHandle` is a handle with what the application allows it. `getHandleConnectionFlags(progress, handle)` gives the flags of a handle; `ConnectionProgress` is a connect state or the same three facts from `ConnectionState` and the options. |
| **resize session** | `resizeSession`, started with a `ResizeInput`: a press on one of the eight controls of a node. `resizeNode(input, context)` is a whole resize by one step without a pointer, for the arrow keys. |
| **select session** | `selectSession`, the marquee. Its state holds the `Marquee` with the rectangle to show. `selectOnClick`, `selectOnDragStart`, `selectAll`, `clearSelection` and `replaceSelection` are the other rules: functions from the `SelectedIds` to `SelectionChanges`. `getSelectionBounds` is the rectangle of the nodes-selection box. |
| **pan and zoom rules** | `canPanZoom(sample, target, options, state)` answers with a `PanZoomVerdict`: `accept`, `prevent` (do nothing, but keep the page still) or `ignore`. |
| `DragModifier` | A function in the position pipeline of a drag, `(positions, context) => positions` over the absolute positions of all moved nodes (snap to grid is the built-in one). |
| `ResizeModifier` | The same for a resize, `(rect, context) => rect` over the absolute rectangle of the node. The limits of the control and the extents hold for the result. |
| `EdgePathFn` | A function from end points to an SVG path and label position. The built-ins are registered as `default`, `straight`, `step`, `smoothstep`, `simplebezier`. |
| `SpatialIndex` | The interface behind "what is here?": `LinearIndex` is the reference, `GridIndex` the default. |
| **spatial queries** | `getNodeEntry(node)` makes the entry of a node (`always`: in every rectangle, for a node that is unmeasured or dragged); `getNodesInViewport`, `getIntersectingNodes`, `isNodeIntersecting`, `getEdgesInRect` and `getClosestHandle` ask any index. |
| **kernel function names** | Upstream names are kept where a function has an upstream counterpart (`addEdge`, `getBezierPath`, `getNodesBounds`, …). The names of the functions that have none are fixed by the wave 1 briefs, not here. |
| **`getMoveMessage(step, position)`** | What the message `node.a11yDescription.ariaLiveMessage` is told about a node moved with a key: the direction in a word and the position in whole numbers. |
| **geometry helpers** | Without an upstream counterpart: `rectContainsPoint(rect, point)` and `rectContainsRect(outer, inner)` (shared edges count as inside), `getDistanceToRect(point, rect)` (0 inside), `getUnionOfRects(rects)` (`null` when empty), `rectToRendererRect(rect, transform)`, `rendererRectToRect(rect, transform)`. `<name>Into(target, ...)` is the variant of a kernel function that writes into `target` and returns it. |
| **graph helpers** | Without an upstream counterpart: `indexRootParents(nodes)` (the `rootParentIndex` option of `resolveNodeGeometry` by node id, for `zIndexMode: 'auto'`), `indexChildren(nodes)` and `updateChildIndex(index, added, removed)` (the parent-to-children index and its update in place). |
| **edge helpers** | Without an upstream counterpart: `groupEdgesByZ(edges)` (edge ids by stacking order, low to high), `describeMarker(marker)` and `MarkerDescription` (what to draw for a marker, `null` for an unknown type), `edgePaths` (the built-in path functions by edge type), `getPathBounds(path)`, `getPointAtFraction(path, fraction)`, `getNearestPointOnPath(path, position)` `samplePath(path, maxError)` and `getPathCurves(path)` (a path measured without a DOM), `EdgeZIndexNode` (the fields of a node that `getElevatedEdgeZIndex` reads). |
| **viewport helpers** | Without an upstream counterpart: `placeAt(viewport, zoom, screen, flow)` (the viewport that shows a flow point at a screen point, without limits), `wheelZoomFactor(sample, isMac)` and `wheelPanDelta(sample, mode, isMac)` (a wheel sample as a zoom factor and as screen pixels), `interpolateZoom(from, to)` and `interpolateLinear(from, to)` (the way between two `ZoomView`s, `[centerX, centerY, width]` in flow units). |
| **defaults table** | `model/defaults.ts`: every upstream default in one place, each with the upstream file and line it was read from. |
| **differential test** | A property test that feeds the same generated input to a kernel function and to the pinned upstream function and compares the results (`*.oracle.spec.ts`, helper in `tools/oracle`). |

## Runtime contracts

Abstract classes in the primitives package, used as injection tokens. One instance of each per flow.

| Contract | Owns |
|---|---|
| `FlowOptions` | One signal per option, `get(name)`, resolved from the input, then the nearest `withDefaults()`, then the defaults table. |
| `FlowEvents` | The event hub: one typed channel per output, plus `transaction` (every committed transaction) and `transactionFrame` (the frames of a live one). Outputs and `injectFlowEvent()` are fed from here. |
| `FlowTransactions` | The write path: `transact`, live transactions, guards, interceptors, apply, inverse. `openMeta()` is the meta of the transaction that is open around the caller, for a write that comes after a wait. |
| `FlowCommands` | Named commands: `execute(id, args)` and `canExecute(id)`. |
| `Keymap` | Key bindings to commands, activation keys, key state. |
| `NodesState`, `EdgesState` | The entity stores. Nodes: `ids`, `node(id)`, `geometry(id)`, `handles(id)`, `measured(id)`, `children(id)`, `isDeclared(id)` for a node a directive in a template defines, and the signal `nodesInitialized`. Edges: `ids`, `edge(id)`, `endpoints(id)`, `zIndex(id)`, `connections(query)`. Both: `selectedIds`, `list()`, and `arrayConnected`, whether an array defines the elements or directives do. |
| `ViewportState` | The viewport signal and the container size. |
| `ConnectionState` | The connection in progress, in upstream's shape. |
| `SelectionState` | Selecting and clearing, the marquee and the nodes-selection box. |
| `InteractionState` | The active gesture and whether a pointer is down. |
| `InputPipeline` | The one listener set of a flow; turns native events into samples. |
| `ElementRegistry` | Which element is which part: node, handle, edge, pane, resize control, … |
| `HandleRegistry` | Handle descriptors by node, type and id. |
| `FlowClock` | Frames and timers: `BrowserClock`, `ServerClock`, `ManualClock`. |
| `FlowMeasurer` | Node sizes and handle bounds, read in one batch per frame. |
| `FlowWriter` | Writes the elements of nodes and edges, in one pass for the whole flow: `write(kind, id, fn)`, `follow(kind, signal)`. |
| `SpatialService` | The spatial indexes kept in step with the stores; visible ids and queries. `nodeFilter` leaves nodes without an element. |
| `FitViewController` | Fit view, initially and on demand. |
| `NodeIntersections` | Which nodes overlap a node or a rectangle. |
| `FlowDeletion` | `deleteElements`: what goes with a deleted element, the guard, one transaction. |
| `ElementTypes` | Which types of nodes and edges something draws. The kit says it; without the kit nobody knows. `ElementType` is one, `ElementTypeLists` what `connect()` takes. |
| `DirectiveSources` | The nodes and edges that `wlNode` and `wlEdge` define in a template. |
| `PortalRegistry` | Templates rendered in another layer. |
| `EdgeLayer` | The renderer seam for edges: SVG by default, Canvas or WebGL as extensions. `choiceOf(edges)`, when a layer has it, is what a flow can be drawn with (`EdgeRendererChoice`), by name (`EdgeRendererName`: `svg`, `canvas`, `webgl`). |
| `provideEdgeLayer(create)` | Provides an `EdgeLayer` for the flows below. A renderer package wraps it, as `provideCanvasEdgeLayer()` does. |
| `FlowAnnouncer` | What is spoken to assistive technology. |
| `FlowDiagnostics` | Error codes, development checks, the debug log. |
| `FlowTools` | The door for agents: the catalogue of exposed tools as a signal, and `call(name, input)`. Empty unless `withAgentTools()` is provided. |
| `AgentTools`, the token `AGENT_TOOLS` | What `withAgentTools()` brings to a flow: it makes the `FlowTools` and describes the commands. |

**scope**: the set of these services for one flow, bound by `provideFlowScope()`. A flow adopts the nearest unclaimed `<wl-flow-provider>` or creates its own; nested flows are isolated. **runtime**: the scope seen as one object, `FlowRuntime`, from `injectFlowRuntime()`. **override**: a provider in `FLOW_OVERRIDES` that replaces a contract in every scope below it, for tests and for services without a feature of their own. **flow instance**: `WireloomInstance`, what `injectFlow()` returns.

**extension point**: a token whose values add up over the injector levels, from the outside in; `provideExtension(token, factory)` adds to one and `injectExtensions(token)` reads it, as the kit does for `withEdgePaths()` and `provideNodeTypes()`.

Supporting types: `FlowGesture` with its claim and session types, `FlowCommand`, the sample types, the guard and interceptor function types, `DragModifier`, `EdgePathFn`. `testing-internal/` is the directory of the primitives that holds render helpers, the sample driver, graph fixtures, fakes of every contract and render counters for the library's own tests.

## Input

| Term | Meaning |
|---|---|
| **sample** | A typed value made from a native event: `PointerSample`, `WheelSample`, `KeySample`; `FocusSample` for where the focus went. Carries positions in client, container and flow coordinates, buttons, modifiers, pointer kind, a time stamp and the resolved target. |
| **target** | What a sample hit, resolved through the `ElementRegistry`: the innermost registered part, the node or edge it belongs to, and the boundaries crossed. |
| **interaction boundary** | An area that opts out: `wlNoDrag`, `wlNoPan`, `wlNoWheel`, `wlNoKey`. The xyflow class names `nodrag`, `nopan`, `nowheel`, `nokey` are honoured as boundaries too (options `noDragClass` and its siblings, `noKeyClass` included). |
| **key scope** | The option `keyScope`: `document` (default, every flow of the page hears a key) or `element` (only the flow that contains the focus). |
| **gesture** | A `FlowGesture`: `recognize(sample, context)` returns nothing, a **claim** or a **pending claim** with a threshold; a claim comes with a session (`move`, `end`, `cancel`) that owns the pointer. Registered with `provideFlowGesture()` or `withGestures()`. |
| **arbiter** | Gives each pointer to at most one gesture, by priority and declared coexistence. |
| **built-in gestures** | Pane pan, wheel zoom, wheel pan, pinch, double-click zoom, node drag, selection drag, marquee, connect, click-connect, reconnect, resize, minimap pan and zoom. The type `BuiltInGesture` has their names, the constant `gesturePriorities` their priorities. |
| **marquee** | The selection rectangle drawn on the pane (upstream: "user selection"). |
| **nodes-selection box** | The box around a multi-selection that can be dragged (upstream: "nodes selection"). |
| **sample driver** | Test tooling that feeds samples to the pipeline without a browser. |

## Headless directives (primitives)

Selectors are attributes; classes carry the `Wl` prefix (`WlNode`); `exportAs` equals the selector.

| Directive | Role |
|---|---|
| `wlFlow` | A flow on any element. Declares every behavioural input and output once. |
| `wlViewport` | The transformed layer. The only writer of the viewport transform. |
| `wlPane` | The background surface that receives pan, marquee and pane clicks. |
| `wlNode` | A node. `[id]`, `[(position)]`, `[(selected)]`, …; provides the node context. |
| `wlNodeView` | An element for a node that is in the flow already, from an array or `addNodes()`. Only `[id]`; it defines nothing and provides the same context. `alsoWrite(fn)` adds to what is written to the element when the node changes. |
| `wlDragHandle` | Restricts where a node can be dragged from. |
| `wlHandle` | A handle on any element. |
| `wlEdgeLayer`, `wlEdge` | The edge layer and one edge. `#edge="wlEdge"` exposes `endpoints()`, `path()`, `labelPosition()`. `#layer="wlEdgeLayer"` has `offer(ids)`, the edges a renderer may draw instead of SVG, and `drawn()`, the ids of those it draws now. |
| `wlEdgeView` | An element for an edge that is in the flow already. Only `[id]`; it defines nothing and exposes the same as `wlEdge`. |
| `wlConnectionLine` | The line shown while connecting. |
| `wlSelectionBox`, `wlNodesSelection` | The marquee rectangle and the nodes-selection box. |
| `wlReconnectAnchor` | A grab area at one end of an edge. |
| `wlResizeControl` | A resize control for one direction. |
| `*wlPortal="target"` | Renders its template in another layer: `viewport-back`, `viewport-front`, `edge-labels`, `root`. |
| `wlNoDrag`, `wlNoPan`, `wlNoWheel`, `wlNoKey` | Interaction boundaries. |

## Kit components and templates (`@wireloom/core`)

| Selector | Upstream name |
|---|---|
| `<wire-loom>` (class `Wireloom`, `exportAs: "wireloom"`) | `ReactFlow`, `SvelteFlow`, `VueFlow` |
| `<wl-flow-provider>` (primitives) | `ReactFlowProvider` |
| `<wl-handle>` | `Handle` |
| `<wl-panel>` | `Panel` |
| `<wl-viewport-portal>`, `<wl-edge-label-renderer>`, `<wl-edge-label>` | `ViewportPortal`, `EdgeLabelRenderer`, Svelte's `EdgeLabel` |
| `<wl-edge-reconnect-anchor>` | Svelte's `EdgeReconnectAnchor` |
| `<svg:g wlBaseEdge>`, `<svg:g wlEdgeText>` | `BaseEdge`, `EdgeText` |
| `<ng-template wlNodeType="name" let-node>`, `<ng-template wlEdgeType="name" let-edge>`, `<ng-template wlConnectionLine let-connection>`, `<ng-template wlMiniMapNode let-node>` | type maps, slots and custom components |
| `<wl-background>`, `<wl-controls>`, `<wl-control-button>`, `<wl-minimap>`, `<wl-node-resizer>`, `<wl-node-resize-control>`, `<wl-node-toolbar>`, `<wl-edge-toolbar>` | the additional components, each a secondary entry point |
| `wlControlsBefore` on content of `<wl-controls>` | Svelte's `before`. All other content is its `after`. |

The structural parts of the shell are internal and use attribute selectors with the prefix `wlKit` (`div[wlKitPane]`, `g[wlKitEdge]`). The classes behind the public names: `FlowProvider` for `<wl-flow-provider>`; `ConnectionLineTemplate` and `MiniMapNodeTemplate` for the two templates; `BuiltInEdge`, the base of the five built-in edge types. `wlNodeTypeOf` and `wlEdgeTypeOf` on the type templates take the array the data is typed from and are never read. `<wire-loom>` hands its arrays to `wlFlow` as `nodesOf` and `edgesOf`.

| Type | What custom content receives |
|---|---|
| `NodeContext`, `EdgeContext` | One signal per prop: what `injectNodeContext()` and `injectEdgeContext()` return, under the tokens `NODE_CONTEXT` and `EDGE_CONTEXT` |
| `NodeTemplateContext`, `EdgeTemplateContext` | The context of a type template: the props, and all of them as `$implicit` |

Only the kit writes `angular-flow__*` classes (as upstream writes `react-flow__*`) and keeps the `--xy-*` custom properties. Class names are output for styling and for the upstream test suite; no library code reads them.

## Configuration and extension points

`provideWireloom(...features)` at application, route or component level. A child level adds to its parent or overrides it key by key.

`provideFlow()` in the providers of a component gives it the services of the flow in its own template, so it can call `injectFlow()`.

| Feature | Adds |
|---|---|
| `withDefaults({ … })` | Default values for options. |
| `withGestures(…)`, `provideFlowGesture()` | Gestures: add, replace, remove. |
| `withCommands(…)`, `provideFlowCommand()` | Commands. |
| `withKeymap({ … })` | Key bindings. |
| `provideFlowKeys([…])` | The keys of a plugin. `withKeymap()` wins over them. |
| `withGuards({ canConnect, beforeConnect, beforeReconnect, beforeDelete })` | Guards. |
| `withChangeInterceptors(…)` | Change interceptors. |
| `withDragModifiers(…)` | Drag modifiers. |
| `withResizeModifiers(…)` | Resize modifiers. |
| `withEdgePaths({ … })` | Edge types as path functions. |
| `provideNodeTypes({ … })` from `@wireloom/core` | The node types of a plugin. `[nodeTypes]` and `wlNodeType` win over them. |
| `withIdFactory(fn)` | Generated ids. |
| `withMessages({ … })` | Labels and announcements. |
| `withSpatialIndex(factory)` | The spatial index implementation. |
| `withClock(clock)` | The clock. |
| `withAgentTools({ expose, project, confirm, types, access, functions, prefix })` from `@wireloom/primitives/agent-tools` | The tool catalogue for agents. Off until provided. |
| `withAgentCode({ compile })` from `@wireloom/primitives/agent-code` | Lets an agent write JavaScript: the command `flow.runCode`, and `{ code }` where a setting is a function. Off until provided, also with full access ([ADR-0039](../adr/0039-agent-code.md)). |
| `withAgentSettings()` from `@wireloom/core/agent-settings` | The commands `flow.getSettings` and `flow.setSettings`: an agent sets up the canvas. Off until provided. |
| `withWebMcp(options)` from `@wireloom/primitives/webmcp` | Registration of the catalogue with the browser (WebMCP). |

**guard**: a function that answers "may the user do this?" before a transaction is built. `canConnect` is upstream's `isValidConnection`; the `before*` guards may rewrite, veto and be asynchronous. Guards run in the injection context of the flow.
**interceptor**: a function `(changes, next) => next(changes)` that sees every transaction before the application does.
**behaviour**: code that runs in the injection context of each node, edge or flow, registered with `provideNodeBehavior()` and its siblings; the hook for plugins that attach to every element.

## Plugins

| Name | Meaning |
|---|---|
| `WlHistory`, `[wlHistory]`, `#x="wlHistory"` | The directive that gives a flow undo and redo. Inputs `historyLimit`, `historyFilter`, `historyGroup`. |
| `injectHistory()`, `FlowHistory` | `undo`, `redo`, `canUndo`, `canRedo`, `clear`. |
| `HistoryFilter`, `HistoryGroup` | Whether a transaction is a step, and whether it belongs to the step before it. |
| `joinKeyMoves`, `joinFieldEdits` | The grouping by default: arrow-key moves that follow each other within a second, and what is typed into one field of the data of a node. |
| `WlClipboard`, `[wlClipboard]`, `#x="wlClipboard"` | The directive that gives a flow copy, cut, paste and duplicate. Inputs `clipboardOffset`, `clipboardPlacement`, `clipboardFilter`, `systemClipboard`. |
| `injectClipboard()`, `FlowClipboard` | `copy`, `cut`, `paste`, `duplicate`, `canCopy`, `canPaste`. |
| `ClipboardContent`, `ClipboardResult` | Nodes and edges that are pasted; the ids an operation was about. |
| `PasteOptions` | Where to paste. |
| `ClipboardFilter` | What of a content may be pasted, and whether it comes from outside of the page. |
| `WlContextMenu`, `[wlContextMenu]`, `#x="wlContextMenu"` | The directive that opens a menu for a node, an edge, the selection or the pane. Takes one template, or one per kind. |
| `WlMenu`, `[wlMenu]`; `WlMenuItem`, `button[wlMenuItem]` | The element of a menu, and an entry that runs a command. |
| `ContextMenuTarget`, `ContextMenuKind`, `ContextMenuTemplates` | What was right-clicked and where; its kind; the templates per kind. |
| `WlLasso`, `[wlLasso]` | The directive that selects with a free shape, in place of the marquee or beside it. Input `lassoMode`. |
| `LassoMode` | `replace` or `complement`. |
| `WlFreehand`, `[wlFreehand]` | The directive that draws freehand annotations. Inputs `freehandColor`, `freehandWidth`. |
| `FreehandNode`, `freehandNodeTypes` | The component of the node type `freehand`, and the map for a flow without `wlFreehand`, which provides it. |
| `FreehandData`, `FreehandNodeType` | The data of a stroke node, and the node. |
| `WlGrouping`, `[wlGrouping]`, `#x="wlGrouping"` | The directive that gives a flow groups and collapsing. Inputs `groupType`, `groupPadding`, `groupOnDrop`, `collapsedSize`, `collapsedType`. |
| `injectGrouping()`, `FlowGrouping` | `create`, `dissolve`, `collapse`, `expand`, `toggle`, `isCollapsed`, `canCreate`, `canDissolve`, `canCollapse`, `canExpand`. |
| `CreateGroupOptions`, `GroupTargets`, `CollapseOptions` | What an operation is about: the nodes, the data of a new group, and whether `by: 'children'` or `by: 'edges'` is hidden. |
| `parentsFirst` | The nodes with each parent before its children, for a `controlled` application. |
| `data.wlGrouping` | The reserved key under which a node and an edge keep what is collapsed. |
| `packedRTree`, `dynamicRTree`, `hierarchicalGrid` | Factories for `withSpatialIndex()`, from `@wireloom/plugins/spatial-index`. |
| `WlHelperLines`, `[wlHelperLines]`, `#x="wlHelperLines"` | The directive that lines nodes up while they are dragged or resized. Inputs `helperLinesTolerance`, `helperLinesReach`, `helperLinesOffKey`. |
| **guide** (helper lines) | A line through edges or centres that are in line, or a gap that is as wide as another one. |
| `--wl-helper-lines-color` | The colour of the guides. |
| `WlEditableEdges`, `[wlEditableEdges]` | The directive for edges with control points the user can edit. Inputs `editableEdgeTypes`, `canEditEdge`, `edgePointLabels`. The gesture is named `edge-point`. |
| `editableEdgePaths` | The edge types `editable-linear`, `editable-catmull-rom` and `editable-bezier`, for `withEdgePaths()`. |
| `linearPath`, `catmullRomPath`, `bezierPath` | The path functions behind them. |
| `carryPoints`, `EdgeEnds` | The rule for control points when an end of their edge moves, and the ends. |
| `EdgePointLabels` | The texts of the controls. |
| `AddEdgePoint`, `EdgePointRef` | The inputs of the commands `edgePoint.add`, `edgePoint.move` and `edgePoint.remove`. |
| `WlNodeSource`, `[wlNodeSource]` | A palette item. Inputs `nodeSourceTarget`, `nodeSourcePreview`, `nodeSourceTouchAction`; `insert()`, `dragging`. |
| `WlDropZone`, `[wlDropZone]`, `#x="wlDropZone"` | Where items can be dropped. Inputs `dropZoneTypes`, `dropZoneDisabled`, `dropZoneAnnouncement`; `over`, `accepts()`. |
| `NodeSourceItem` | A node without its position and, unless given, without an id. |
| `DndInsertOptions` | The input of the command `dnd.insert`: a `NodeSourceItem` and a `position`. |
| `NodeSourcePreviewContext` | What the preview template gets: the item and `over`. |
| `WlExport`, `[wlExport]`, `#x="wlExport"` | The directive that makes pictures of a flow. No inputs. |
| `injectExport()`, `FlowExport` | `toSvg`, `toPng`. |
| `PictureOptions`, `PngOptions`, `PicturePart` | What a picture shows; with a pixel ratio; what can be left out of it. |
| `FlowPicture`, `PictureProblem` | A picture with its size; what it does not show. |
| `WlPersistence`, `[wlPersistence]`, `#x="wlPersistence"` | The directive that saves and restores a flow. Its value is the key. Inputs `storageAdapter`, `snapshotVersion`, `snapshotMigrations`, `autosave`, `autosaveDelay`. |
| `injectPersistence()`, `FlowPersistence`, `RestoreOptions` | `save`, `saveSoon`, `restore`, `remove`, `loading`, `unsaved`, `error`. |
| `FlowSnapshot`, `toSnapshot()`, `fromSnapshot()` | A stored diagram with its versions; from and to a `FlowDocument`. |
| `StorageAdapter`, `localStorageAdapter()`, `indexedDbAdapter()` | Where snapshots are stored. |
| `SnapshotMigration`, `SnapshotMigrations`, `StoredDocument`, `StoredElement` | From one version to the next; a document of an older version, of which only the outline is known. |
| `PersistenceError`, `PersistenceErrorCode` | Why something was not saved or restored: `storage`, `data`, `invalid`, `newer`, `migration`. |
| `injectNodeForm(schema, options)` | A Signal Form that edits the `data` of a node (`@wireloom/plugins/forms`). Options `nodeId`, `label`, `defaults`. |
| `bindNodeForm(group, options)` | Makes a Reactive Form edit the `data` of a node. Options `nodeId`, `label`. |
| `NodeFormOptions`, `NodeSignalFormOptions` | The options of the two. |
| `WlPorts`, `[wlPorts]`, `#x="wlPorts"` | The rules for typed ports (`@wireloom/plugins/ports`), on the flow or its provider. Inputs `portOf`, `portMessage`; `refusal`, `explain()`. |
| `WlPort`, `[wlPort]`, `#x="wlPort"` | The type of a handle. Input `portMax`; `full`, `fits`. Writes `data-wl-port`, `data-wl-port-full`, `data-wl-port-fits`. |
| `injectPorts()`, `FlowPorts` | The ports of the flow: `refusal`, `explain(connection)`. |
| **port** | A handle with a type, and maybe a maximum of connections. |
| `Port`, `PortType`, `PortTypes` | What a handle is; what a type accepts and is called; the types of a flow by name. |
| `PortRefusal` | Why a connection is refused: `reason`, `handle`, `source`, `target`, `max`, `message`. |
| `PortResolver`, `PortMessage` | The functions for `portOf` and `portMessage`. |
| `ShapeNode`, `shapeNodeTypes` | The one component of the shape, note, annotation and text nodes, and the map for `[nodeTypes]`. |
| `ShapeType` | `rectangle`, `rounded`, `stadium`, `ellipse`, `diamond`, `hexagon`, `parallelogram`, `triangle`, `cylinder`, `note`, `annotation` or `text`. |
| `ShapeData`, `ShapeNodeType` | The data of a shape node, and the node. |
| `shapeOutline`, `ShapeOutline`, `ShapeAnchor` | The pure function for the path, the handles and the box of the text of a shape, and what it returns. |
| `shapeHandles` | The handles of a shape as `Node.handles`, for edges in the server's HTML. |
| `provideShapeLabels`, `ShapeLabels` | The texts for assistive technology. |
| `injectNodeAnimation()`, `NodeAnimation` | `animateNodes`, `cancel`, `running` and `reducedMotion` for the nodes of one flow. |
| `NodeTarget`, `NodeAnimationOptions` | Where a node goes, and the duration and easing of the way. |
| `AnimatedEdge`, `AnimatedEdgeData` | The edge type with a travelling marker, and what it reads from `data`: `shape`, `duration`, `radius`. |
| `WlAlongPath`, `[wlAlongPath]` | The directive that moves an SVG element along a path. Inputs `wlAlongPath`, `wlAlongDuration`. |
| `easeLinear`, `easeCubicIn`, `easeCubicOut`, `easeSineInOut`, `easeBackOut` | Easings for node animations and viewport transitions. The default is `easeCubicInOut` of the kernel. |
| `injectAgUi()`, `AgUi` | The flow for an agent that speaks AG-UI: `tools`, `context`, `state`, `refused`, `run`, `handle(event)`, `cancel()`. |
| `AgUiEvent`, `AgUiTool`, `AgUiContext`, `AgUiToolMessage` | The parts of the protocol the bridge reads and writes, as structural types of our own. |
| `AgUiState` | The diagram as shared state: `nodes` and `edges` by id, as the projection shows them. |
| `AgUiRun`, `AgUiRunStatus`, `AgUiRunError`, `AgUiInterrupt` | The run of the agent as signals: `status`, `steps`, `agents`, `interrupts`, `error`, `nodes(nodeOf)`. |
| `AgUiStep`, `AgUiStepStatus`, `AgUiStepNodes`, `AgUiAgent` | A step and where it is, which node a step is about, and a sub-agent. |

## Edge routing (`@wireloom/routing`)

| Name | Meaning |
|---|---|
| `withEdgeRouting()`, `EdgeRoutingOptions` | The feature that leads the edges of the named types with a router. |
| **router**, `EdgeRouter` | Finds the way of one edge around nodes. Plain data in, corners out, at once or later. |
| `RouteRequest`, `RouteObstacle`, `EdgeRoute`, `RoutePoint` | What a router is asked, a node in its way, its answer, and one corner of it. |
| `orthogonalRouter()`, `OrthogonalRouterOptions` | The router with horizontal and vertical segments. |
| `workerRouter()`, `serveRouter()`, `RouterPort` | A router in a worker of the application (`@wireloom/routing/worker`): the side of the page, the side of the worker, and what carries the messages. |
| `routedEdgePath` | The path function that draws the corners in `pathOptions.points`. |
| **bridge** | The small arc of an edge where it crosses another one. |

## Renderers (`@wireloom/renderers`)

| Name | Meaning |
|---|---|
| `provideCanvasEdgeLayer()`, `CanvasEdgeLayerOptions` | Draws the edges of a flow on a canvas. Options `renderer`, `labelFontSize`, `levelOfDetail`, `messages`. |
| `injectEdgeRenderer()` from `@wireloom/renderers/canvas` | The signal with what draws the edges of a flow; writing to it changes it while the flow runs. |
| `NodeLevelOfDetail` | Below which zoom nodes are pictures on the canvas and have no element, and the text on a picture: `below`, `label`. |
| `CanvasEdgeLayerMessages` | The texts of the tab stop in front of the edges on the canvas. |
| `provideWebglEdgeLayer()` | Draws the lines and markers of the edges with WebGL2, and everything else as `provideCanvasEdgeLayer()`, with its options. The canvas draws the lines too while there is no WebGL2. |

## Collaboration (`@wireloom/collab`)

| Name | Meaning |
|---|---|
| `WlCollab`, `[wlCollab]`, `#x="wlCollab"` | The directive that keeps a flow and a Yjs document the same. Its value is the `Y.Doc`, or a map in it. Inputs `collabSeed`, `collabAwareness`, `collabUser`. |
| `injectCollab()`, `FlowCollab` | `participants`, `publish`. |
| `CollabPresence`, `<wl-collab-presence />` | The cursors and selections of the others. |
| `CollabParticipant`, `CollabUser` | Somebody else in the diagram; how somebody is shown to the others. |
| `CollabAwareness`, `AwarenessState` | What the flow needs of the awareness of a Yjs provider; what one client says about itself. |
| `LocalAwareness` | An awareness for clients in one page, for tests and demonstrations. |
| `wireloom` | The map of a `Y.Doc` and the field of the awareness that belong to the flow. |

## Compute (`@wireloom/compute`)

| Name | Meaning |
|---|---|
| **kernel** (compute) | A calculation in WebAssembly with a fallback in JavaScript that gives the same results. Not `@wireloom/kernel`. |
| `injectCompute()`, `Compute`, `ComputeOptions` | The kernels for the caller: `forceLayout(graph, signal)` and `backend`. The application makes the worker. |
| `serveCompute()`, `ComputePort` | The side of the worker. |
| `ComputeBackend` | What a result was computed in: `'wasm'` or `'js'`. |
| `ForceGraph`, `ForceNode`, `ForceEdge`, `ForceLayout` | The plain data of a force layout. A `LayoutGraph` is a `ForceGraph`, and a `ForceLayout` is a `LayoutResult`. |

## Custom element (`@wireloom/elements`)

| Name | Meaning |
|---|---|
| `defineWireloomElement(name?, options?)` | Defines the element. Does nothing on a server, or when the name is taken. |
| `<wire-loom-element>`, `WireloomElement` | The flow as a custom element, and its type. `instance` has the commands and queries. |
| `WireloomElementOptions`, `ElementPart` | What all elements of a name have: `parts`, `plugins`, `features`, `providers`; and a part, alone or with its inputs. |
| `WireloomElementProperties`, `WireloomElementEventMap`, `InputsOf` | The properties and the events of the element, and the inputs of a component as plain values. |
| `HostNodeTemplate`, `HostNodeTypes` | A function of the host that draws the nodes of a type, and the map of them. |
| `HostNode`, `HostNodeProps`, `HostHandleOptions` | What that function gets: `props`, `instance`, `watch()` and `handle()`; the properties of its node; the options of a handle. |

## Layout

| Name | Meaning |
|---|---|
| `LayoutEngine`, `LayoutGraph`, `LayoutResult` | The contract of an algorithm: plain data in, positions out. `dagreEngine()`, `elkEngine()`, `treeEngine()` and `forceEngine()` implement it. |
| `injectAutoLayout()`, `AutoLayout` | `run`, `cancel` and `running`, for the flow the caller is inside. |
| `workerEngine()`, `serveLayout()` | An engine in a worker of the application: the side of the page, and the side of the worker. |

## Developer tools (`@wireloom/devtools`)

| Name | Meaning |
|---|---|
| `Devtools`, `<wl-devtools>` | The developer tools of the flow it is in. Two-way input `open`. An empty element in a production build without `provideDevtools()`. |
| `provideDevtools()` | Keeps the panel in a production build. |
| `--wl-devtools-width`, `--wl-devtools-height` | The size of the panel. |

## Testing an application

Exported by `@wireloom/primitives/testing`, and by `@wireloom/core/testing`, which adds nothing.

| Term | Meaning |
|---|---|
| **harness** | An object that finds a part of a flow in a test, reports its state and acts on it as a user does. |
| `FlowHarness` | A flow, from `FlowHarness.find(fixture, id)`. Finds nodes and edges by id; `connect`, `pan`, `zoom`, `marquee`, `press`, `advance`, `settle`. |
| `NodeHarness`, `EdgeHarness`, `HandleHarness` | One node, edge or handle. |
| `SampleDriver` | The public sample driver. It names elements, and the flow resolves them. |
| `provideWireloomTesting(options)`, `WireloomTestingOptions` | Repeatable flows: ids that count up, sizes from the options, a `ManualClock`, transitions that jump unless `animate` is set. |
| `HandleToPlace` | What the option `handlePosition` is asked about. |
| `PointerOptions`, `DragOptions` | What is special about a sample or a drag of the driver. |

## Commands

`viewport.zoomIn`, `viewport.zoomOut`, `viewport.zoomTo`, `viewport.panBy`, `viewport.set`, `viewport.fitView`, `selection.selectAll`, `selection.clear`, `selection.delete`, `selection.move`, `connection.cancel`, `flow.setInteractive`. For reading and editing the graph (WP-195): `graph.describe`, `graph.getTypes`, `graph.getNodes`, `graph.getEdges`, `graph.find`, `graph.addNodes`, `graph.addEdges`, `graph.updateNodes`, `graph.updateEdges`, `graph.moveNodes`, `graph.remove`, `graph.patch` (add, update and remove in one step), `selection.get`, `selection.set`, `viewport.get`. Extensions add their own under their own prefix: `history.undo`, `history.redo`, `clipboard.copy`, `clipboard.cut`, `clipboard.paste`, `clipboard.duplicate`, `group.create`, `group.dissolve`, `group.collapse`, `group.expand`, `edgePoint.add`, `edgePoint.move`, `edgePoint.remove`, `edgePoint.focus`, `dnd.insert`.

## Agents

The decision is [ADR-0017](../adr/0017-agent-tools.md); the protocols are described in [agent-interfaces.md](../research/agent-interfaces.md).

| Term | Meaning |
|---|---|
| **agent** | Software that acts for a person through tools instead of a pointer or a keyboard: the agent of a browser, the copilot of an application. A user of the library like any other. |
| **tool** | A command offered to agents: a name (the prefix and the command id with `_` for `.`), a description, an input schema, optionally a result schema, and three statements. |
| **tool metadata** | What a `FlowCommand` carries to become a tool. A command without it is never offered to an agent. |
| `readOnly`, `consequential`, `untrustedContent` | The three statements of a tool: it changes nothing; it cannot be taken back in one step or destroys work; its result contains text the application does not control. |
| **catalogue** | The tools a flow exposes right now, the signal `tools` of `FlowTools`. It follows `canExecute` and the `expose` option. |
| **call** | `FlowTools.call(name, input)`: validate, check availability, confirm, run as one transaction with the origin `agent`, answer with plain data. |
| **result**, **refusal** | The two answers of a call. A refusal is `{ ok: false, error: { code, message, issues } }` with the code `invalid-input`, `unknown-tool`, `unavailable`, `rejected` or `failed`. A call never throws. |
| **projection** | The `project` option: the function every node and edge passes through before an agent sees it. |
| **confirmation** | The `confirm` option: the function asked before a consequential command runs for an agent. |
| **looks** | What an agent may say about how a node or an edge is drawn: a style of harmless properties, arrow heads, the background of a label. `lookSchemas` describes it, `lookIssues(kind, element)` checks it, `mergeLooks()` puts it on what an element has, and `graphInputIssues(input, context)` checks the whole input of a tool ([ADR-0036](../adr/0036-agents-and-looks.md)). |
| **described type** | The `types` option (`AgentTypes`, `AgentType`): what an agent is told about a node or edge type, and the schema its `data` is checked against by `typeIssues(types, wanted, current)`. Read with `graph.getTypes`. |
| **agent settings** | What an agent has set of the canvas on top of the template (`AgentSettings`): options, backgrounds, minimap and controls. Plain data, no part of the document and of undo ([ADR-0037](../adr/0037-agents-and-the-canvas.md)). |
| **full access** | What `withAgentTools({ access: 'full' })` gives an agent (`AgentAccess`): everything a developer sets, without code. `lookSchemasOf(access)` and `fullLookIssues(kind, element)` are its rules, and `allowsMoreOf(changes)` says whether a change lets a person do more ([ADR-0038](../adr/0038-full-access.md)). |
| **named function** | A function of the application that an agent chooses by name (`AgentFunction`, `AgentFunctions`). It needs no `withAgentCode()`. |
| **agent code** | A function an agent has written (`AgentCode`, `{ code }`). `CompileAgentCode` makes a function of it, from the token `AGENT_CODE`. |
| **adapter** | The translation of the catalogue to one protocol. It holds no flow logic and no validation. |
| `validateInput(schema, value)`, `describeFlow(document, options)`, the model schemas | The pure half, in the kernel directory `tools`: validation against the supported subset of JSON Schema, the compact description of a flow, and the data model as JSON Schema. |
| `modelSchemas` | The data model as JSON Schema, by type name: `modelSchemas.Node`. |
| `validateSchema(schema)` | What is wrong with the schema of a tool; empty when the validator supports it. Called when a command is registered. |
| `InputLimits`, `defaultInputLimits` | How much work an input may cause. |
| `FlowProjection`, `projectNode(node, projection)`, `projectEdge(edge, projection)` | The projection in the kernel, and an element as an agent sees it. `AgentProjection` of the primitives is assignable to it. |
| `pickProperties`, `makeOptional`, `arrayOf` | Build the input schema of a command from the model schemas. |
| `toolResult(result)`, `toolRefusal(code, message, issues)` | The two answers of a call. |
| `withWebMcp()`, **binding** | The WebMCP adapter and the one file that names the browser API or Angular's WebMCP API. |
| `provideWebMcpTesting()`, `WebMcpTestingController` | The fake model context for unit tests, in `@wireloom/primitives/webmcp/testing`. |
| `injectAgUi()` | The AG-UI adapter (`@wireloom/plugins/ag-ui`): `tools`, `context` and `state` for the run input, `handle(event)` for the event stream, `run` for what the agent is doing. |
| `flowCatalog(options)` | The A2UI adapter (`@wireloom/plugins/a2ui`): a catalog with a `Flow` component for the Angular renderer of A2UI. |
| `FlowCatalogOptions` | What the application decides about the catalog of an A2UI agent: `id`, `components`, `instructions`, and what `FlowSettings` has. |
| `FlowSettings` | What it decides about the flows of agents: `nodeTypes`, `edgeTypes`, `limits`, `layout`, `ariaLabelConfig`. |
| `AgentGraphLimits` | The most `nodes` and `edges` an agent may send for one flow. |
| `FlowLayoutEngine`, `FlowLayoutGraph`, `FlowLayoutNode`, `FlowLayoutResult`, `FlowDirection` | What lays out the nodes an agent gives no place, as structural types: every `LayoutEngine` of `@wireloom/layout` fits, and the plugin needs no import of that package. |

## Composition API

| Function | Returns |
|---|---|
| `injectFlow()` | The flow instance: upstream's instance methods plus `transact()` and `commands`. |
| `injectFlowRuntime()` | The runtime contracts as one object. |
| `injectNodes()`, `injectNode(id)`, `injectInternalNode(id)`, `injectInternalNodes()`, `injectNodesData(ids)`, `injectNodesInitialized(options)` | Node signals. |
| `injectEdges()`, `injectEdge(id)`, `injectEdgesData(ids)`, `injectNodeConnections(options)` | Edge signals. |
| `injectViewport()`, `injectOnViewportChange(handlers)`, `injectViewportInitialized()` | The viewport. |
| `injectNodeId()`, `injectNodeContext()`, `injectEdgeContext()` | The node or edge the caller is inside. |
| `injectConnection(selector?)`, `injectOnSelectionChange(handler)`, `injectInteraction()` | What the user is doing. |
| `injectKeyPress(keyCode, options)`, `injectFlowCommands()` | Keys and commands. |
| `injectFlowTools()` from `@wireloom/primitives/agent-tools` | The tool catalogue and `call()`: what an agent may do, usable from application code and tests. |
| `injectAgentSettings()` from `@wireloom/core/agent-settings` | What an agent has set of the canvas, to save it, restore it or take it back. |
| `injectPartInputs()`, `PART_INPUTS`, `CanvasPart` | The values the background, the minimap and the controls show: their inputs, unless a feature gives others. `@internal`: for the kit, not for applications. |
| `toDeclarations()`, `Declarations` | A `style` of data as CSS names with units. `@internal`: for the kit, not for applications. |
| `handleOf()`, `injectMoveOf()` from `@wireloom/primitives/agent-tools` | The rules for an edit of an agent: which handle an edge gets, and how far a node moves. `@internal`: for `@wireloom/plugins/ag-ui`, not for applications. |
| `injectFlowEvent(name, handler)`, `injectChangeInterceptor(fn)` | Events and interceptors with automatic clean-up. |
| `injectUpdateNodeInternals()` | A request to re-measure nodes. |
| `nodesState(initial)`, `edgesState(initial)` | An `ElementsSignal`: a writable signal with `apply(changeset)`, for application code outside a flow. |

## Proof

| Term | Meaning |
|---|---|
| **parity** | Behaving like upstream at the pin. Where React Flow, Svelte Flow and Vue Flow disagree, React Flow is the reference. |
| **deviation** | A deliberate difference from upstream, recorded in an ADR and listed in [public-api.md](public-api.md). |
| **parity suite** | The vendored upstream Playwright suite, run unmodified with `FRAMEWORK=angular`. |
| **ratchet** | `e2e/parity/passing/WP-xxx.txt`: the upstream tests a work package turned green. A listed test may never fail again. |
| **import shim** | A generated module under `upstream/packages/` that re-exports kernel functions, so an upstream spec that imports engine source tests our kernel. |
| **oracle** | `tools/oracle`: the pinned upstream packages as a development dependency, for differential tests. The only place besides the reference apps that may import xyflow. |
| **conformance suite** | The same scripted interaction replayed against a React Flow page and an Angular page, results compared (WP-304). |
| **render counter** | Test tooling that counts how often a view executes; how "one moving node re-executes one view" is asserted. |
| **API golden** | One `.api.md` file per entry point that records its public API. A change to a golden is reviewed as an API change. Tool descriptions and schemas are part of it. |
| **test id** | The `data-testid` values React Flow writes, with the prefix `wl__` instead of `rf__`: `wl__wrapper` on the flow, `wl__node-<id>`, `wl__edge-<id>`, `wl__background`, `wl__controls`, `wl__minimap`. They are for the tests of applications; the upstream suite uses none of them. |
| **reference pages** | `apps/reference`: pages built with the pinned `@xyflow/react`, one per scenario family of the conformance suite, each with a matching Angular page. |

## Plan

| Term | Meaning |
|---|---|
| **work package** (WP-xxx) | A unit of work with exclusive paths, dependencies, deliverables and acceptance criteria. Who builds what, where. |
| **story** (US-xxx-nn) | What somebody can do when a work package is done, with acceptance criteria. The number is the work package's. |
| **epic** (Enn) | A group of stories with one goal, covering one or more work packages. |
| **persona** | Who a story is for: **end user** (edits a diagram), **keyboard user** (works with the keyboard or assistive technology), **application developer** (builds with the library), **extension author** (adds behaviour from outside), **agent** (software that acts for a person through tools), **maintainer** (develops and releases the library). |
| **story kind** | **parity** (as upstream), **angular** (the Angular-native shape of a capability), **system** (a property of the design: cost, isolation, determinism, a seam), **beyond** (not in upstream). |
| **integrator** | The person or agent who owns the shared paths, the manifest and the merges. |
| **interface change request** (ICR) | How a work package asks for a change outside its paths. |
