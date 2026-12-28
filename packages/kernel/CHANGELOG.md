# @wireloom/kernel

## 1.0.0-rc.1

No changes in this release.

## 1.0.0-rc.0

### Major Changes

- 2abec7d: The first release of Wireloom, a node editor for Angular with the data model of React Flow and Svelte Flow.
  
  `@wireloom/kernel` is the engine in plain TypeScript, `@wireloom/primitives` the runtime and the headless
  directives, and `@wireloom/core` has `<wire-loom>` and its parts. They are zoneless, built on signals, render on
  the server and hydrate. All three always carry the same version.

### Minor Changes

- 37d5440: The geometry functions of xyflow under the same names (`clampPosition`, `snapPosition`, `getBoundsOfRects`, `nodeToRect`, `pointToRendererPoint` and the rest), rectangle containment, distance, union and conversion helpers, and `…Into` variants that write into an object you supply.
- a787fdd: The graph half of the kernel: `resolveNodeGeometry` for the absolute position, bounds and z of one node from the node and its parent, `expandParents`, `changeParent`, `validateGraph`, a child index with ancestor and descendant queries, a connection index, and the graph helpers of xyflow under the same names (`getIncomers`, `getOutgoers`, `getConnectedEdges`, `getNodesBounds`, `getNodesInside`, `getElementsToRemove`, `calculateNodePosition` and the rest).
- 05bc9d3: The write model: the change creators of xyflow, `applyNodeChanges` and `applyEdgeChanges`, `NodeChangeset` and `EdgeChangeset`, `applyChangesToMap` for entities kept by id, `invert`, and `createTransaction`, `mergeTransactions` and `coalesce`. Unlike xyflow, an `add` change that carries an `index` is inserted there.
- 5e8c5da: The edge functions of xyflow under the same names: the path functions, `getHandlePosition`, `getElevatedEdgeZIndex`, `isEdgeVisible`, `addEdge`, `reconnectEdge`, `getMarkerId` and `createMarkerIds`. New are `resolveEdgeEndpoints`, `groupEdgesByZ`, `describeMarker`, the registry `edgePaths` with its type `EdgePathFn`, and four functions that measure a path without a DOM: `getPathBounds`, `getPointAtFraction`, `getNearestPointOnPath` and `samplePath`.
- 7dbecc7: The spatial index: `SpatialIndex` with `LinearIndex`, the reference, and `GridIndex`, the default, and the queries built on it: `getNodeEntry`, `getNodesInViewport`, `getIntersectingNodes`, `isNodeIntersecting`, `getEdgesInRect` and `getClosestHandle`.
- 636a281: The viewport math of xyflow as pure functions: `constrain`, `translateBy`, `scaleTo`, `scaleBy` and `placeAt`, `getViewportForBounds`, `fitViewport` and `getViewportForCenter`, `calcAutoPan` and `constrainAutoPan`, wheel input as numbers, and `createViewportTransition`, an animated move as a function of time.
- 8d1c9f2: The drag session: `dragSession` moves a node, a selection or the nodes-selection box, with snapping, modifiers, extents, growing parents and auto-pan, as plain state and effects. `moveNodes` moves nodes by a delta through the same pipeline, and `snapToGridModifier` is the first built-in `DragModifier`.
- 7772950: The connect session: `connectSession` runs a connection dragged from a handle, one made with two clicks and the reconnecting of an edge by the same rules, `isConnectionValid` holds those rules, and `getHandleConnectionFlags` says what a handle shows meanwhile. Nothing is read from the DOM.
- a3bae66: The select session: `selectSession` draws the marquee and selects the nodes in it with their edges, and emits changes only when what it finds changes. `selectOnClick`, `selectOnDragStart`, `selectAll`, `clearSelection` and `replaceSelection` hold the other rules of selecting, and `getSelectionBounds` is the box around a selection.
- ee5f57f: The resize session: `resizeSession` resizes a node from one of its eight controls, inside its size limits, its parent and around its children, with an optional aspect ratio and a veto for every frame. `resizeNode` does the same by one step, for the keyboard.
- 6cb5d2e: Pan and zoom as a pure session: `canPanZoom` holds every rule that decides whether an input may move the viewport, and `panZoomSession` turns presses, wheel samples and double clicks into viewports and descriptions of the move events, with drag pan, wheel zoom, pan on scroll, pinch and double tap as in xyflow.
- c19d185: The pure half of agent support: `modelSchemas`, the data model as JSON Schema with descriptions for a model; `validateInput`, which checks untrusted input against a schema within fixed limits and applies defaults; `validateSchema`, which refuses a schema with a rule the validator would not check; `describeFlow`, a compact description of a flow with filters, pages and a size limit; `projectNode` and `projectEdge`, which apply the projection of an application; and `pickProperties`, `makeOptional`, `arrayOf`, `toolResult` and `toolRefusal` for authors of tools.
- f12d5fe: Commands and keys work. `injectFlowCommands()` runs a command by name and says with a signal whether it can run; `provideFlowCommand()` and `withCommands()` add or replace commands at any level, and `flow.setInteractive` locks the diagram. `withKeymap()` binds, rebinds and removes shortcuts, the key options of xyflow are bindings in the same keymap, and `injectKeyPress()` tells whether a key is held. The kernel has `parseKeyCode` and `matchKeyCode`.
- 059f44d: `<wl-minimap>` of `@wireloom/core/minimap`: the whole flow in small, with the visible part. It can pan and zoom the flow, and its nodes can be drawn by a component or a template. The kernel has `getMiniMapView`, `panByMiniMap` and `zoomByMiniMap`.
- f785b1d: `<wl-node-toolbar>` of `@wireloom/core/node-toolbar`: content beside a node, or beside several, that keeps its size when the viewport is zoomed. The kernel has `getNodeToolbarTransform`.
- 5b90191: Edge toolbar: `<wl-edge-toolbar>` in `@wireloom/core/edge-toolbar` and `getEdgeToolbarTransform`.
- 0ceb0ff: Fixes of React Flow 13.1.0. The messages `node.a11yDescription.default` and `node.a11yDescription.keyboardDisabled` have the texts their names say; an application that overrides one of them has to swap them. A modifier key whose release the page did not hear, for example behind a tool for screenshots, no longer stays held. A key combination works again and again while its modifier stays down, and a key counts as held while others come and go.
- 72124e1: Transactions have a new origin, `derived`, for what a plugin computes from the rest of the state. The history leaves it out, and the edge routing uses it, with the label `route`, for ways that follow an array the application has written.
- 72124e1: `withResizeModifiers()` adds steps to a resize, as `withDragModifiers()` does to a drag. They run before the limits of the control. The helper lines use it, so `(resize)` and `(resizeEnd)` tell the snapped size, and a snap no longer passes `minWidth`, `maxWidth`, `minHeight` or `maxHeight`.
- 8cf9d4b: Accessibility. Nodes, the flow and the box around a selection have names, and every text the library speaks comes from the message table. `withMessages()` has new keys: `flow.ariaLabel`, `node.ariaLabel`, `node.ariaRoleDescription`, `edge.ariaLabel`, `edge.ariaRoleDescription`, `selection.ariaLabel`, `selection.ariaLiveMessage`, `connect.ariaLiveMessage`, `delete.ariaLiveMessage`, `controls.zoom.ariaLiveMessage` and `command.<id>` for the name of a control button. An object of the type `FlowMessages` has to have them; one for `withMessages()` does not.
  
  Selections, connections, deletions and the zoom of the controls are announced. After a deletion with the keyboard the focus goes to the next node or edge. A pannable minimap takes the focus and the arrow keys move the view. An edge outside the view that gets the focus is brought in. With reduced motion the viewport moves without a transition. A selected edge in dark mode has more contrast, and `prefers-contrast: more` gives stronger lines.
- 1985742: `Edge.pathOptions` has `points`: where the line goes between its two ends, in flow coordinates. An `EdgePathFn` gets them with the other options. They are for custom path functions, such as the ones of a router or of an edge with waypoints; the built-in types ignore them. The tools for agents take at most 1,000 of them.
