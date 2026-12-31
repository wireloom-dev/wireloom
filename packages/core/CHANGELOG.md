# @wireloom/core

## 1.1.0

### Minor Changes

- 42d393e: AI agents can decide how a diagram looks: colours, borders, fonts, the style of an edge and its label, and arrow heads, with the agent tools, AG-UI and A2UI. The new tool `graph.getTypes` tells an agent which node and edge types there are, and the option `types` of `withAgentTools()` says what their `data` holds, such as an icon. An agent that names a type nothing draws is now refused; it used to get the default node. Styles cannot load addresses or move an element over the page.
  
  With `withAgentSettings()` from the new entry point `@wireloom/core/agent-settings` an agent also sets up the canvas: backgrounds, light or dark, the minimap, the controls, and the options of `<wire-loom>`. It adds the parts your template does not have. `injectAgentSettings()` lets you save, restore and reset what was set.
  
  `withAgentTools({ access: 'full' })` lets an agent change everything a developer can: any CSS with addresses, class names, HTML attributes, what a person may do with an element, the options for keyboards and screen readers, and what draws the edges. It is off by default, and it does not let an agent send code: with `functions` you name functions of your own, such as rules for connections, and the agent chooses one. AG-UI follows the option; A2UI has it in `flowCatalog()`.
  
  The edges of a flow can change between SVG, canvas and WebGL while it runs: `injectEdgeRenderer()` from `@wireloom/renderers/canvas`, and the option `renderer` for the start.
  
  `withAgentCode()` from the new entry point `@wireloom/primitives/agent-code` lets an agent write JavaScript: with the tool `flow.runCode`, and in `flow.setSettings` where a setting is a function. It is off by default, also with full access. The code can do everything your page can, so read the guide first; `confirm` is asked before each run and gets the code.

### Patch Changes

- Updated dependencies [42d393e]
  - @wireloom/kernel@1.1.0
  - @wireloom/primitives@1.1.0

## 1.0.0

### Major Changes

- 2abec7d: The first release of Wireloom, a node editor for Angular with the data model of React Flow and Svelte Flow.
  
  `@wireloom/kernel` is the engine in plain TypeScript, `@wireloom/primitives` the runtime and the headless
  directives, and `@wireloom/core` has `<wire-loom>` and its parts. They are zoneless, built on signals, render on
  the server and hydrate. All three always carry the same version.

### Minor Changes

- f496952: Agent tools are an entry point of their own: `withAgentTools()`, `injectFlowTools()` and their types come from
  `@wireloom/primitives/agent-tools`. A command has a `title`, which `<wl-control-button>` shows, and `commands.list()`
  has the `tool` of a built-in command only with `withAgentTools()`.
- 8ed45e8: Edges on a canvas follow a change at the cost of what has changed. A dragged node writes only its own edges, a selected edge keeps its line, and a page without server content does not make the SVG of edges the canvas draws. An edge layer of your own is provided with `provideEdgeLayer(() => new MyLayer())`. An application without such a layer does not ship the code that works for one.
- 63a0ded: Pages from a server hydrate cleanly, also with content in a toolbar, an edge label or a viewport portal. A click
  on a node or an edge before the hydration counts, panels, controls, minimaps and a forced colour scheme keep
  their place and their colours meanwhile, a toolbar waits until its node or edge is measured, and the server asks
  for no frame. An `InputPipeline` of your own implements `replay()`.
- 4bf3431: Stylesheets: `@wireloom/core/styles/style.css`, `base.css` and `xy-theme.css`, forked from xyflow with the class
  prefix `angular-flow` and the same `--xy-*` custom properties, and `@wireloom/primitives/styles/primitives.css` with
  the structural rules of a headless canvas.
- 3fb4f8d: Nodes are rendered, on the server too. `wlNode` places, hides, measures and registers any element or component, and `injectNodeId()` and `injectNodeContext()` give everything inside it one signal per property. `<wire-loom>` draws its nodes with the classes, attributes, `style` and size of React Flow: the types `default`, `input`, `output` and `group`, component classes in `[nodeTypes]` and templates with `wlNodeType`. `(nodeClick)`, `(nodeDoubleClick)`, `(nodeContextMenu)`, `(nodeMouseEnter)`, `(nodeMouseMove)` and `(nodeMouseLeave)` fire, and `provideNodeBehavior()` runs code for each node.
- fd7b258: Edges. `wlEdge` has the end points, the path and the label position of an edge as signals, for every type registered with `withEdgePaths()`, and `injectEdgeContext()` has everything else. `wlEdgeLayer` hosts the renderer of a package and falls back to SVG. The kit draws the five built-in types with markers and labels, hosts `[edgeTypes]` and `<ng-template wlEdgeType>`, and has `g[wlBaseEdge]` and `g[wlEdgeText]` for custom edges. The outputs `(edgeClick)`, `(edgeDoubleClick)`, `(edgeContextMenu)`, `(edgeMouseEnter)`, `(edgeMouseMove)` and `(edgeMouseLeave)` are emitted.
- 47c297f: Portals: `*wlPortal` renders its template in another layer of the flow, on the server too, and `wlPortalOutlet` is where a layer shows it. In the kit, `<wl-edge-label-renderer>`, `<wl-edge-label>` and `<wl-viewport-portal>`. A `@defer` block with a `hydrate` trigger between the flow and a portal is not supported.
- 7171ce0: Handles. `wlHandle` makes any element inside a node a connection point, and `<wl-handle>` gives it the classes and attributes of upstream. Handles may come, go and change at any time: their node is measured again and its edges follow. Edges between the built-in nodes are drawn, also on the server when the nodes declare their size and handles.
- 1f50d74: Connections. Dragging from one handle to another adds an edge, and so do two clicks (`connectOnClick`). The line snaps to the nearest handle within `connectionRadius`, and the viewport pans at the side of the flow. `isValidConnection` and `beforeConnect`, or `withGuards()`, decide what is connected. The flow draws the line with `connectionLineType`, `connectionLineStyle`, `connectionLineClass` and its markers, with a component (`connectionLineComponent`) or with `<ng-template wlConnectionLine>`; `wlConnectionLine` gives the path to markup of your own. The command `connection.cancel` gives a connection up, and `injectConnection()` tells what is being connected.
- 8ae653f: Edge reconnection. With `edgesReconnectable`, or `reconnectable` on an edge (`true`, `"source"` or `"target"`), an end of an edge can be dragged to another handle. The flow rewrites the edge in one transaction and emits `(reconnect)`; in the `controlled` mode it only emits. `beforeReconnect`, also in `withGuards()`, refuses or changes the new edge and may be asynchronous. `(reconnectStart)` and `(reconnectEnd)` tell the edge and how it ended. Custom edges place `<wl-edge-reconnect-anchor>`, or `wlReconnectAnchor` on any element of a headless edge.
- 0ab899a: Selection. A click selects a node or an edge, the multi-selection key adds to the selection, and a drag with the selection key, or on the empty pane with `selectionOnDrag`, draws a rectangle that selects what is in it. After it a box around the nodes can be dragged and clicked. `(selectionChange)`, `(selectionStart)`, `(selectionEnd)`, `(selectionClick)`, `(selectionContextMenu)` and the outputs about the pane tell of it, `SelectionState` reads and changes the selection, and the commands `selection.selectAll` and `selection.clear` do so for shortcuts and agents. `wlPane`, `wlSelectionBox` and `wlNodesSelection` bring all of it to markup of your own.
- 7fb8880: Deletion, the keyboard and what a screen reader hears. Backspace, or the key of `deleteKeyCode`, runs the command `selection.delete`; `FlowDeletion.deleteElements` does the same from code. A delete asks the `beforeDelete` guard, which may be asynchronous or keep a part, is one transaction, and is told by `(edgesDelete)`, `(nodesDelete)` and `(delete)`. Enter or Space selects the node or edge with the focus, Escape deselects it, and the arrow keys move the selected nodes through the command `selection.move`. A node that gets the focus from the keyboard comes into view. `<wire-loom>` has the descriptions nodes and edges refer to and a live region, which says where a node went and whatever `FlowAnnouncer` is given.
- f8ad707: `<wl-panel>` places your own controls at a corner or a side of the flow, also inside `<wl-viewport-portal>`, and the pointer and the wheel over it do not pan, zoom or select. `[forceColorMode]` pins a flow to `light` or `dark` whatever the page uses.
- dee176e: `@wireloom/core/background`: `<wl-background>` paints dots, lines or crosses that pan and zoom with the flow. It is part of the server HTML, and several can lie on top of each other when each has an `id` of its own.
- db6160a: `<wl-controls>` and `<wl-control-button>` of `@wireloom/core/controls`: buttons to zoom, to fit the view and to lock the flow, each of which runs a command, and your own buttons beside them.
- 059f44d: `<wl-minimap>` of `@wireloom/core/minimap`: the whole flow in small, with the visible part. It can pan and zoom the flow, and its nodes can be drawn by a component or a template. The kernel has `getMiniMapView`, `panByMiniMap` and `zoomByMiniMap`.
- fe4eeae: Resizing nodes. `wlResizeControl` makes any element a control for a side or a corner of a node, with limits, the aspect ratio, one direction and a veto for every step. `<wl-node-resizer>` and `<wl-node-resize-control>` of `@wireloom/core/node-resizer` have the look of xyflow. A resize is one transaction, and cancelling it restores the start. `position` of `wlResizeControl` is `undefined` when it is not given; `controlPosition` has the side or corner that holds.
- f785b1d: `<wl-node-toolbar>` of `@wireloom/core/node-toolbar`: content beside a node, or beside several, that keeps its size when the viewport is zoomed. The kernel has `getNodeToolbarTransform`.
- 5b90191: Edge toolbar: `<wl-edge-toolbar>` in `@wireloom/core/edge-toolbar` and `getEdgeToolbarTransform`.
- 5de5013: Testing support for applications, in `@wireloom/core/testing` and `@wireloom/primitives/testing`. `FlowHarness`, `NodeHarness`, `EdgeHarness` and `HandleHarness` find the parts of a flow by id, report their state, and connect, drag, click and delete as a user does. `SampleDriver` feeds the input of a flow with a pointer, a wheel and keys, without a browser. `provideWireloomTesting()` makes a flow repeatable: ids count up, sizes and handle positions come from the test, time is a `ManualClock`, and transitions jump. Nothing in it needs a test runner or `@angular/cdk`.
- 72124e1: Content of `<wl-controls>` with `wlControlsBefore` comes before the built-in buttons, as `before` of Svelte Flow does.
- 72124e1: `provideNodeTypes()` registers the node types of a plugin, so an application does not have to pass them. `wlFreehand` uses it: `[nodeTypes]="freehandNodeTypes"` is only needed for a flow that shows strokes without the directive. `provideExtension()`, which such functions are made of, is public.
- 94b780a: A mounted flow takes less memory, and nodes that move together, in a drag or an animation, take less time per frame. `WlHandle` has `ngDoCheck` and `ngOnDestroy` instead of `ngOnInit` and `ngOnChanges`.
  
  With `onlyRenderVisibleElements`, a node that a drag only carries along has an element in view only. The node under the pointer keeps its element everywhere.
- f8ad707: Accessibility. Nodes, the flow and the box around a selection have names, and every text the library speaks comes from the message table. `withMessages()` has new keys: `flow.ariaLabel`, `node.ariaLabel`, `node.ariaRoleDescription`, `edge.ariaLabel`, `edge.ariaRoleDescription`, `selection.ariaLabel`, `selection.ariaLiveMessage`, `connect.ariaLiveMessage`, `delete.ariaLiveMessage`, `controls.zoom.ariaLiveMessage` and `command.<id>` for the name of a control button. An object of the type `FlowMessages` has to have them; one for `withMessages()` does not.
  
  Selections, connections, deletions and the zoom of the controls are announced. After a deletion with the keyboard the focus goes to the next node or edge. A pannable minimap takes the focus and the arrow keys move the view. An edge outside the view that gets the focus is brought in. With reduced motion the viewport moves without a transition. A selected edge in dark mode has more contrast, and `prefers-contrast: more` gives stronger lines.
- 0f94e2e: `ng add @wireloom/core`, generators for a flow, a custom node, a custom edge and a gesture, and the migrations of `ng update`.

### Patch Changes

- 6601f68: A flow with `onlyRenderVisibleElements` below a component with `provideFlow()` shows each node and edge once after hydration.
- ca12d75: `FlowHarness.connect()` can make the connections of the loose `connectionMode`: where a node has no handle of the type, it takes the one of the other type with the given id.
- 07be74b: The classes and attributes of all handles are written in one pass per flow, together with the nodes and edges.
  `WlHandle.alsoWrite()` lets a directive on the element of a handle write in the same pass.
- 6601f68: The elements of nodes and edges are written in one pass per flow, which keeps the first render of a large flow
  short. `WlNodeView.alsoWrite()` lets a directive on the element of a node write in the same pass.
- 72124e1: `class` and `style` of `<wl-control-button>` go to the button, as in React Flow.
- 72124e1: Styles written for React have their units everywhere, so `strokeDasharray: 5` of an edge is `5` and not `5px`. `domAttributes` of nodes and edges follow the same rules: `true` is an attribute without a value, `null` takes away the one of the library, and names with a field of their own are left out. A click on an edge label or an edge toolbar with `selectEdgeOnClick` is a click on the edge: it leaves only that edge selected, and is a change by the user. A part of a plugin can have the same with `selectsEdge: true`.
- 0ceb0ff: Fixes of React Flow 13.1.0. The messages `node.a11yDescription.default` and `node.a11yDescription.keyboardDisabled` have the texts their names say; an application that overrides one of them has to swap them. A modifier key whose release the page did not hear, for example behind a tool for screenshots, no longer stays held. A key combination works again and again while its modifier stays down, and a key counts as held while others come and go.
- 72124e1: The wheel over `<wl-minimap>` does not scroll or zoom the page when `zoomable` is off, as in React Flow.
- 72124e1: The templates of the kit have no `style` attributes, so a page with the Content-Security-Policy `style-src 'self'` works without `style-src-attr 'unsafe-inline'`, unless it uses a plugin that still has some. A flow of the primitives takes the rules for `wlSelectionBox` and `wlNodesSelection` from `primitives.css`, or brings its own.
- d10e766: A second `<wl-minimap>` in one flow has a title with an id of its own. The first keeps the id React Flow gives it.
- 2a47dc5: New nodes are measured in the tick that makes them, as in React Flow. No frame shows them hidden, without their edges, or in a view that `fitView` has yet to move, and they are seen up to 30 ms earlier. A size that changes later still arrives about a frame later.
- 3a276d9: The inputs of `<wl-node-resizer>` and `<wl-node-resize-control>` that have a default take `undefined` for it, as a prop of
  React Flow does.
- 967242a: With `onlyRenderVisibleElements` and a renderer for the edges, a pan with thousands of edges in view is faster. When the nodes are pictures (`levelOfDetail`) it takes a quarter of the time. The renderer gets the edges around the view as well and keeps them until one in view is missing. Edges in SVG are the same as before.
- Updated dependencies [f496952]
- Updated dependencies [8ed45e8]
- Updated dependencies [6601f68]
- Updated dependencies [a7a0d9c]
- Updated dependencies [ca12d75]
- Updated dependencies [63a0ded]
- Updated dependencies [07be74b]
- Updated dependencies [5c5e2bc]
- Updated dependencies [6601f68]
- Updated dependencies [e9a7f60]
- Updated dependencies [4bf3431]
- Updated dependencies [37d5440]
- Updated dependencies [a787fdd]
- Updated dependencies [05bc9d3]
- Updated dependencies [5e8c5da]
- Updated dependencies [7dbecc7]
- Updated dependencies [636a281]
- Updated dependencies [8d1c9f2]
- Updated dependencies [7772950]
- Updated dependencies [a3bae66]
- Updated dependencies [ee5f57f]
- Updated dependencies [6cb5d2e]
- Updated dependencies [c19d185]
- Updated dependencies [f1c3556]
- Updated dependencies [48ea6f4]
- Updated dependencies [78a0f6a]
- Updated dependencies [e77f767]
- Updated dependencies [b63f7e9]
- Updated dependencies [831a11b]
- Updated dependencies [8af591d]
- Updated dependencies [f12d5fe]
- Updated dependencies [3fb4f8d]
- Updated dependencies [efe1c46]
- Updated dependencies [fd7b258]
- Updated dependencies [47c297f]
- Updated dependencies [7171ce0]
- Updated dependencies [1f50d74]
- Updated dependencies [8ae653f]
- Updated dependencies [0ab899a]
- Updated dependencies [7fb8880]
- Updated dependencies [218579a]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [f8ad707]
- Updated dependencies [8cafd44]
- Updated dependencies [2abec7d]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0
  - @wireloom/kernel@1.0.0

## 1.0.0-rc.1

### Patch Changes

- Updated dependencies [8cafd44]
  - @wireloom/primitives@1.0.0-rc.1
  - @wireloom/kernel@1.0.0-rc.1

## 1.0.0-rc.0

### Major Changes

- 2abec7d: The first release of Wireloom, a node editor for Angular with the data model of React Flow and Svelte Flow.
  
  `@wireloom/kernel` is the engine in plain TypeScript, `@wireloom/primitives` the runtime and the headless
  directives, and `@wireloom/core` has `<wire-loom>` and its parts. They are zoneless, built on signals, render on
  the server and hydrate. All three always carry the same version.

### Minor Changes

- f496952: Agent tools are an entry point of their own: `withAgentTools()`, `injectFlowTools()` and their types come from
  `@wireloom/primitives/agent-tools`. A command has a `title`, which `<wl-control-button>` shows, and `commands.list()`
  has the `tool` of a built-in command only with `withAgentTools()`.
- 8ed45e8: Edges on a canvas follow a change at the cost of what has changed. A dragged node writes only its own edges, a selected edge keeps its line, and a page without server content does not make the SVG of edges the canvas draws. An edge layer of your own is provided with `provideEdgeLayer(() => new MyLayer())`. An application without such a layer does not ship the code that works for one.
- 63a0ded: Pages from a server hydrate cleanly, also with content in a toolbar, an edge label or a viewport portal. A click
  on a node or an edge before the hydration counts, panels, controls, minimaps and a forced colour scheme keep
  their place and their colours meanwhile, a toolbar waits until its node or edge is measured, and the server asks
  for no frame. An `InputPipeline` of your own implements `replay()`.
- 4bf3431: Stylesheets: `@wireloom/core/styles/style.css`, `base.css` and `xy-theme.css`, forked from xyflow with the class
  prefix `angular-flow` and the same `--xy-*` custom properties, and `@wireloom/primitives/styles/primitives.css` with
  the structural rules of a headless canvas.
- 3fb4f8d: Nodes are rendered, on the server too. `wlNode` places, hides, measures and registers any element or component, and `injectNodeId()` and `injectNodeContext()` give everything inside it one signal per property. `<wire-loom>` draws its nodes with the classes, attributes, `style` and size of React Flow: the types `default`, `input`, `output` and `group`, component classes in `[nodeTypes]` and templates with `wlNodeType`. `(nodeClick)`, `(nodeDoubleClick)`, `(nodeContextMenu)`, `(nodeMouseEnter)`, `(nodeMouseMove)` and `(nodeMouseLeave)` fire, and `provideNodeBehavior()` runs code for each node.
- fd7b258: Edges. `wlEdge` has the end points, the path and the label position of an edge as signals, for every type registered with `withEdgePaths()`, and `injectEdgeContext()` has everything else. `wlEdgeLayer` hosts the renderer of a package and falls back to SVG. The kit draws the five built-in types with markers and labels, hosts `[edgeTypes]` and `<ng-template wlEdgeType>`, and has `g[wlBaseEdge]` and `g[wlEdgeText]` for custom edges. The outputs `(edgeClick)`, `(edgeDoubleClick)`, `(edgeContextMenu)`, `(edgeMouseEnter)`, `(edgeMouseMove)` and `(edgeMouseLeave)` are emitted.
- 47c297f: Portals: `*wlPortal` renders its template in another layer of the flow, on the server too, and `wlPortalOutlet` is where a layer shows it. In the kit, `<wl-edge-label-renderer>`, `<wl-edge-label>` and `<wl-viewport-portal>`. A `@defer` block with a `hydrate` trigger between the flow and a portal is not supported.
- 7171ce0: Handles. `wlHandle` makes any element inside a node a connection point, and `<wl-handle>` gives it the classes and attributes of upstream. Handles may come, go and change at any time: their node is measured again and its edges follow. Edges between the built-in nodes are drawn, also on the server when the nodes declare their size and handles.
- 1f50d74: Connections. Dragging from one handle to another adds an edge, and so do two clicks (`connectOnClick`). The line snaps to the nearest handle within `connectionRadius`, and the viewport pans at the side of the flow. `isValidConnection` and `beforeConnect`, or `withGuards()`, decide what is connected. The flow draws the line with `connectionLineType`, `connectionLineStyle`, `connectionLineClass` and its markers, with a component (`connectionLineComponent`) or with `<ng-template wlConnectionLine>`; `wlConnectionLine` gives the path to markup of your own. The command `connection.cancel` gives a connection up, and `injectConnection()` tells what is being connected.
- 8ae653f: Edge reconnection. With `edgesReconnectable`, or `reconnectable` on an edge (`true`, `"source"` or `"target"`), an end of an edge can be dragged to another handle. The flow rewrites the edge in one transaction and emits `(reconnect)`; in the `controlled` mode it only emits. `beforeReconnect`, also in `withGuards()`, refuses or changes the new edge and may be asynchronous. `(reconnectStart)` and `(reconnectEnd)` tell the edge and how it ended. Custom edges place `<wl-edge-reconnect-anchor>`, or `wlReconnectAnchor` on any element of a headless edge.
- 0ab899a: Selection. A click selects a node or an edge, the multi-selection key adds to the selection, and a drag with the selection key, or on the empty pane with `selectionOnDrag`, draws a rectangle that selects what is in it. After it a box around the nodes can be dragged and clicked. `(selectionChange)`, `(selectionStart)`, `(selectionEnd)`, `(selectionClick)`, `(selectionContextMenu)` and the outputs about the pane tell of it, `SelectionState` reads and changes the selection, and the commands `selection.selectAll` and `selection.clear` do so for shortcuts and agents. `wlPane`, `wlSelectionBox` and `wlNodesSelection` bring all of it to markup of your own.
- 7fb8880: Deletion, the keyboard and what a screen reader hears. Backspace, or the key of `deleteKeyCode`, runs the command `selection.delete`; `FlowDeletion.deleteElements` does the same from code. A delete asks the `beforeDelete` guard, which may be asynchronous or keep a part, is one transaction, and is told by `(edgesDelete)`, `(nodesDelete)` and `(delete)`. Enter or Space selects the node or edge with the focus, Escape deselects it, and the arrow keys move the selected nodes through the command `selection.move`. A node that gets the focus from the keyboard comes into view. `<wire-loom>` has the descriptions nodes and edges refer to and a live region, which says where a node went and whatever `FlowAnnouncer` is given.
- b2fc41d: `<wl-panel>` places your own controls at a corner or a side of the flow, also inside `<wl-viewport-portal>`, and the pointer and the wheel over it do not pan, zoom or select. `[forceColorMode]` pins a flow to `light` or `dark` whatever the page uses.
- dee176e: `@wireloom/core/background`: `<wl-background>` paints dots, lines or crosses that pan and zoom with the flow. It is part of the server HTML, and several can lie on top of each other when each has an `id` of its own.
- db6160a: `<wl-controls>` and `<wl-control-button>` of `@wireloom/core/controls`: buttons to zoom, to fit the view and to lock the flow, each of which runs a command, and your own buttons beside them.
- 059f44d: `<wl-minimap>` of `@wireloom/core/minimap`: the whole flow in small, with the visible part. It can pan and zoom the flow, and its nodes can be drawn by a component or a template. The kernel has `getMiniMapView`, `panByMiniMap` and `zoomByMiniMap`.
- fe4eeae: Resizing nodes. `wlResizeControl` makes any element a control for a side or a corner of a node, with limits, the aspect ratio, one direction and a veto for every step. `<wl-node-resizer>` and `<wl-node-resize-control>` of `@wireloom/core/node-resizer` have the look of xyflow. A resize is one transaction, and cancelling it restores the start. `position` of `wlResizeControl` is `undefined` when it is not given; `controlPosition` has the side or corner that holds.
- f785b1d: `<wl-node-toolbar>` of `@wireloom/core/node-toolbar`: content beside a node, or beside several, that keeps its size when the viewport is zoomed. The kernel has `getNodeToolbarTransform`.
- 5b90191: Edge toolbar: `<wl-edge-toolbar>` in `@wireloom/core/edge-toolbar` and `getEdgeToolbarTransform`.
- 5de5013: Testing support for applications, in `@wireloom/core/testing` and `@wireloom/primitives/testing`. `FlowHarness`, `NodeHarness`, `EdgeHarness` and `HandleHarness` find the parts of a flow by id, report their state, and connect, drag, click and delete as a user does. `SampleDriver` feeds the input of a flow with a pointer, a wheel and keys, without a browser. `provideWireloomTesting()` makes a flow repeatable: ids count up, sizes and handle positions come from the test, time is a `ManualClock`, and transitions jump. Nothing in it needs a test runner or `@angular/cdk`.
- 72124e1: Content of `<wl-controls>` with `wlControlsBefore` comes before the built-in buttons, as `before` of Svelte Flow does.
- 72124e1: `provideNodeTypes()` registers the node types of a plugin, so an application does not have to pass them. `wlFreehand` uses it: `[nodeTypes]="freehandNodeTypes"` is only needed for a flow that shows strokes without the directive. `provideExtension()`, which such functions are made of, is public.
- 94b780a: A mounted flow takes less memory, and nodes that move together, in a drag or an animation, take less time per frame. `WlHandle` has `ngDoCheck` and `ngOnDestroy` instead of `ngOnInit` and `ngOnChanges`.
  
  With `onlyRenderVisibleElements`, a node that a drag only carries along has an element in view only. The node under the pointer keeps its element everywhere.
- 8cf9d4b: Accessibility. Nodes, the flow and the box around a selection have names, and every text the library speaks comes from the message table. `withMessages()` has new keys: `flow.ariaLabel`, `node.ariaLabel`, `node.ariaRoleDescription`, `edge.ariaLabel`, `edge.ariaRoleDescription`, `selection.ariaLabel`, `selection.ariaLiveMessage`, `connect.ariaLiveMessage`, `delete.ariaLiveMessage`, `controls.zoom.ariaLiveMessage` and `command.<id>` for the name of a control button. An object of the type `FlowMessages` has to have them; one for `withMessages()` does not.
  
  Selections, connections, deletions and the zoom of the controls are announced. After a deletion with the keyboard the focus goes to the next node or edge. A pannable minimap takes the focus and the arrow keys move the view. An edge outside the view that gets the focus is brought in. With reduced motion the viewport moves without a transition. A selected edge in dark mode has more contrast, and `prefers-contrast: more` gives stronger lines.
- 0f94e2e: `ng add @wireloom/core`, generators for a flow, a custom node, a custom edge and a gesture, and the migrations of `ng update`.

### Patch Changes

- 6601f68: A flow with `onlyRenderVisibleElements` below a component with `provideFlow()` shows each node and edge once after hydration.
- ca12d75: `FlowHarness.connect()` can make the connections of the loose `connectionMode`: where a node has no handle of the type, it takes the one of the other type with the given id.
- 07be74b: The classes and attributes of all handles are written in one pass per flow, together with the nodes and edges.
  `WlHandle.alsoWrite()` lets a directive on the element of a handle write in the same pass.
- 6601f68: The elements of nodes and edges are written in one pass per flow, which keeps the first render of a large flow
  short. `WlNodeView.alsoWrite()` lets a directive on the element of a node write in the same pass.
- 72124e1: `class` and `style` of `<wl-control-button>` go to the button, as in React Flow.
- 72124e1: Styles written for React have their units everywhere, so `strokeDasharray: 5` of an edge is `5` and not `5px`. `domAttributes` of nodes and edges follow the same rules: `true` is an attribute without a value, `null` takes away the one of the library, and names with a field of their own are left out. A click on an edge label or an edge toolbar with `selectEdgeOnClick` is a click on the edge: it leaves only that edge selected, and is a change by the user. A part of a plugin can have the same with `selectsEdge: true`.
- 0ceb0ff: Fixes of React Flow 13.1.0. The messages `node.a11yDescription.default` and `node.a11yDescription.keyboardDisabled` have the texts their names say; an application that overrides one of them has to swap them. A modifier key whose release the page did not hear, for example behind a tool for screenshots, no longer stays held. A key combination works again and again while its modifier stays down, and a key counts as held while others come and go.
- 72124e1: The wheel over `<wl-minimap>` does not scroll or zoom the page when `zoomable` is off, as in React Flow.
- 72124e1: The templates of the kit have no `style` attributes, so a page with the Content-Security-Policy `style-src 'self'` works without `style-src-attr 'unsafe-inline'`, unless it uses a plugin that still has some. A flow of the primitives takes the rules for `wlSelectionBox` and `wlNodesSelection` from `primitives.css`, or brings its own.
- d10e766: A second `<wl-minimap>` in one flow has a title with an id of its own. The first keeps the id React Flow gives it.
- 2a47dc5: New nodes are measured in the tick that makes them, as in React Flow. No frame shows them hidden, without their edges, or in a view that `fitView` has yet to move, and they are seen up to 30 ms earlier. A size that changes later still arrives about a frame later.
- 3a276d9: The inputs of `<wl-node-resizer>` and `<wl-node-resize-control>` that have a default take `undefined` for it, as a prop of
  React Flow does.
- 967242a: With `onlyRenderVisibleElements` and a renderer for the edges, a pan with thousands of edges in view is faster. When the nodes are pictures (`levelOfDetail`) it takes a quarter of the time. The renderer gets the edges around the view as well and keeps them until one in view is missing. Edges in SVG are the same as before.
- Updated dependencies [f496952]
- Updated dependencies [8ed45e8]
- Updated dependencies [6601f68]
- Updated dependencies [a7a0d9c]
- Updated dependencies [ca12d75]
- Updated dependencies [63a0ded]
- Updated dependencies [07be74b]
- Updated dependencies [5c5e2bc]
- Updated dependencies [6601f68]
- Updated dependencies [e9a7f60]
- Updated dependencies [4bf3431]
- Updated dependencies [37d5440]
- Updated dependencies [a787fdd]
- Updated dependencies [05bc9d3]
- Updated dependencies [5e8c5da]
- Updated dependencies [7dbecc7]
- Updated dependencies [636a281]
- Updated dependencies [8d1c9f2]
- Updated dependencies [7772950]
- Updated dependencies [a3bae66]
- Updated dependencies [ee5f57f]
- Updated dependencies [6cb5d2e]
- Updated dependencies [c19d185]
- Updated dependencies [f1c3556]
- Updated dependencies [48ea6f4]
- Updated dependencies [78a0f6a]
- Updated dependencies [e77f767]
- Updated dependencies [b63f7e9]
- Updated dependencies [831a11b]
- Updated dependencies [8af591d]
- Updated dependencies [f12d5fe]
- Updated dependencies [3fb4f8d]
- Updated dependencies [efe1c46]
- Updated dependencies [fd7b258]
- Updated dependencies [47c297f]
- Updated dependencies [7171ce0]
- Updated dependencies [1f50d74]
- Updated dependencies [8ae653f]
- Updated dependencies [0ab899a]
- Updated dependencies [7fb8880]
- Updated dependencies [218579a]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [8cf9d4b]
- Updated dependencies [2abec7d]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0-rc.0
  - @wireloom/kernel@1.0.0-rc.0
