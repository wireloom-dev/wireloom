# @wireloom/plugins

## 1.1.0

### Minor Changes

- 42d393e: AI agents can decide how a diagram looks: colours, borders, fonts, the style of an edge and its label, and arrow heads, with the agent tools, AG-UI and A2UI. The new tool `graph.getTypes` tells an agent which node and edge types there are, and the option `types` of `withAgentTools()` says what their `data` holds, such as an icon. An agent that names a type nothing draws is now refused; it used to get the default node. Styles cannot load addresses or move an element over the page.
  
  With `withAgentSettings()` from the new entry point `@wireloom/core/agent-settings` an agent also sets up the canvas: backgrounds, light or dark, the minimap, the controls, and the options of `<wire-loom>`. It adds the parts your template does not have. `injectAgentSettings()` lets you save, restore and reset what was set.
  
  `withAgentTools({ access: 'full' })` lets an agent change everything a developer can: any CSS with addresses, class names, HTML attributes, what a person may do with an element, the options for keyboards and screen readers, and what draws the edges. It is off by default, and it does not let an agent send code: with `functions` you name functions of your own, such as rules for connections, and the agent chooses one. AG-UI follows the option; A2UI has it in `flowCatalog()`.
  
  The edges of a flow can change between SVG, canvas and WebGL while it runs: `injectEdgeRenderer()` from `@wireloom/renderers/canvas`, and the option `renderer` for the start.
  
  `withAgentCode()` from the new entry point `@wireloom/primitives/agent-code` lets an agent write JavaScript: with the tool `flow.runCode`, and in `flow.setSettings` where a setting is a function. It is off by default, also with full access. The code can do everything your page can, so read the guide first; `confirm` is asked before each run and gets the code.

### Patch Changes

- ae5616f: The context menu works in a component with a shadow root: its keys are heard, `Shift+F10` opens it on the focused element, and the focus goes back to where it was. A menu also stays open while the focus is in a web component inside it.
- Updated dependencies [42d393e]
  - @wireloom/kernel@1.1.0
  - @wireloom/primitives@1.1.0
  - @wireloom/core@1.1.0

## 1.0.0

### Minor Changes

- 0ceb0ff: `workerRouter()`, `serveRouter()` and `RouterPort` come from `@wireloom/routing/worker`. The history makes one step of what is typed into one field of a node without being asked; `joinFieldEdits` has moved from `@wireloom/plugins/forms` to `@wireloom/plugins/history`. `injectEdgeContext()` has the signal `endpoints`, with the six values the path functions take: `getBezierPath(this.edge.endpoints())`.
- 72124e1: Transactions have a new origin, `derived`, for what a plugin computes from the rest of the state. The history leaves it out, and the edge routing uses it, with the label `route`, for ways that follow an array the application has written.
- 72124e1: `provideNodeTypes()` registers the node types of a plugin, so an application does not have to pass them. `wlFreehand` uses it: `[nodeTypes]="freehandNodeTypes"` is only needed for a flow that shows strokes without the directive. `provideExtension()`, which such functions are made of, is public.
- c0e8f86: `@wireloom/plugins/history`: undo and redo with `wlHistory` on the flow, `injectHistory()` for your buttons, and the commands `history.undo` and `history.redo` with their keys. A limit, a filter and a rule that joins transactions decide what a step is. Undo takes back what went through this flow and leaves alone what another participant or your own code has written since.
- aa86f57: `@wireloom/plugins/clipboard`: copy, cut, paste and duplicate with `wlClipboard` on the flow, `injectClipboard()` for your buttons, and the commands `clipboard.copy`, `clipboard.cut`, `clipboard.paste` and `clipboard.duplicate` with their keys. A paste gets new ids, keeps groups and the edges inside, and is one step for undo. It works between flows and browser tabs; what comes from outside of the page is checked first.
- ac890b2: `@wireloom/plugins/helper-lines`: `wlHelperLines` on the flow lines nodes up while they are dragged or resized. Edges, centres and equal gaps snap within a tolerance in pixels of the screen, and guides show what is in line. Extents and the grid win, `Alt` switches it off as long as it is held, and only the nodes near by are looked at.
- 6601f68: Drag and drop from a palette: `wlNodeSource` and `wlDropZone` in `@wireloom/plugins/dnd`, on Pointer Events, with a preview, keyboard insertion and the command `dnd.insert`.
- 18ac87d: `@wireloom/plugins/export`: PNG and SVG pictures of the whole diagram or of the visible part, with `wlExport` on the flow and `injectExport()` for your buttons. What a picture cannot show is named in `problems`.
  
  `@wireloom/plugins/persistence`: saves a flow after its changes and restores it, with `wlPersistence` on the flow and `injectPersistence()`. Snapshots have a version and are migrated and checked before anything changes. They go to `localStorage`, IndexedDB or a storage of your own.
- c542417: Forms in nodes: `injectNodeForm()` for Signal Forms and `bindNodeForm()` for Reactive Forms edit the data of a node, one transaction per edit. `joinFieldEdits` makes one step of the undo out of what is typed into a field.
- c542417: Typed ports: `wlPorts` and `wlPort` refuse connections between types that do not fit and beyond the maximum of a port, say why, and mark the handles for a stylesheet.
- 3de08b9: `@wireloom/plugins/grouping`: groups, and collapsing them, with `wlGrouping` on the flow, `injectGrouping()` for your buttons, and the commands `group.create`, `group.dissolve`, `group.collapse` and `group.expand`. A node dropped on a group becomes its child. A collapsed node hides its children, or all that follows it along the edges, and the edges from there end at the node. What is collapsed is saved with the diagram.
- 3de08b9: `@wireloom/plugins/lasso`: selection with a free shape (`wlLasso`), which replaces the marquee or runs beside it, and freehand annotations (`wlFreehand`) that are stored as nodes.
- aa86f57: Context menus for nodes, edges, the pane and the selection, in `@wireloom/plugins/context-menu`.
- 6601f68: `@wireloom/plugins/editable-edges`: edges with control points the user can add, move and remove (`wlEditableEdges`), drawn straight, as a Catmull-Rom spline or as bezier curves. The points move along with the nodes and stay with an edge that is reconnected.
- c542417: `@wireloom/plugins/shapes`: node types for shapes, notes, annotations and text, with handles on their outlines, resizing and text that is edited in place.
- c542417: Animated node positions, edges with a travelling marker and easings, in `@wireloom/plugins/animation`.
- 25bca25: `@wireloom/plugins/ag-ui`: connects a flow to an agent that speaks AG-UI, without a transport and without a dependency. `injectAgUi()` gives the tools, the context and the diagram for the run input, runs the tool calls of the event stream, applies snapshots and JSON Patches as one transaction each, and has the run with its steps, sub-agents and interrupts as signals. What agents may see and do is what `withAgentTools()` says.
- d10e766: `@wireloom/plugins/a2ui`: diagrams in the answers of an agent that speaks A2UI. `flowCatalog()` gives the Angular renderer of A2UI a catalog with a `Flow` component: the agent describes nodes and edges as data, nodes without a place are laid out, a node can show another component of the answer, and clicks, connections, selections and moves go back as the actions the agent asked for. What an agent sends is checked and limited, and it can use only the node and edge types you register. The packages of A2UI are optional peers.
- ac890b2: `@wireloom/plugins/spatial-index`: three indexes for very large graphs, each switched on with `withSpatialIndex()`. `packedRTree` for graphs that are mostly looked at, `dynamicRTree` for crowded layouts in which nodes come and go, and `hierarchicalGrid` for large groups over small nodes. They give the answers of the default index, in the same order.

### Patch Changes

- 8bc0041: `wlLasso` finds the edges of the chosen nodes in one pass over the edges, which saves about 50 ms of about 410 ms on the release over 5,000 nodes. The selected edges are now in the order of your `edges`.
- 72124e1: `NodesState.isDeclared(id)` tells whether a node is defined by `wlNode` in a template. `changeParent()` leaves such a node alone and says so in development, instead of moving it without giving it the parent. `wlGrouping` leaves it alone too, in a flow that has nodes of both kinds.
- 72124e1: `withResizeModifiers()` adds steps to a resize, as `withDragModifiers()` does to a drag. They run before the limits of the control. The helper lines use it, so `(resize)` and `(resizeEnd)` tell the snapped size, and a snap no longer passes `minWidth`, `maxWidth`, `minHeight` or `maxHeight`.
- 72124e1: An edit by an agent follows the same rules through the agent tools and through AG-UI: which handle a new edge gets and how far a node moves.
- 967242a: An export of the whole diagram has the nodes that `levelOfDetail` shows as pictures. Their elements come back for as long as the export takes.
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
- Updated dependencies [f8ad707]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [dee176e]
- Updated dependencies [db6160a]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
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
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [f8ad707]
- Updated dependencies [0f94e2e]
- Updated dependencies [8cafd44]
- Updated dependencies [2abec7d]
- Updated dependencies [3a276d9]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [967242a]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0
  - @wireloom/core@1.0.0
  - @wireloom/kernel@1.0.0

## 1.0.0-rc.1

### Patch Changes

- Updated dependencies [8cafd44]
  - @wireloom/primitives@1.0.0-rc.1
  - @wireloom/core@1.0.0-rc.1
  - @wireloom/kernel@1.0.0-rc.1

## 1.0.0-rc.0

### Minor Changes

- 0ceb0ff: `workerRouter()`, `serveRouter()` and `RouterPort` come from `@wireloom/routing/worker`. The history makes one step of what is typed into one field of a node without being asked; `joinFieldEdits` has moved from `@wireloom/plugins/forms` to `@wireloom/plugins/history`. `injectEdgeContext()` has the signal `endpoints`, with the six values the path functions take: `getBezierPath(this.edge.endpoints())`.
- 72124e1: Transactions have a new origin, `derived`, for what a plugin computes from the rest of the state. The history leaves it out, and the edge routing uses it, with the label `route`, for ways that follow an array the application has written.
- 72124e1: `provideNodeTypes()` registers the node types of a plugin, so an application does not have to pass them. `wlFreehand` uses it: `[nodeTypes]="freehandNodeTypes"` is only needed for a flow that shows strokes without the directive. `provideExtension()`, which such functions are made of, is public.
- c0e8f86: `@wireloom/plugins/history`: undo and redo with `wlHistory` on the flow, `injectHistory()` for your buttons, and the commands `history.undo` and `history.redo` with their keys. A limit, a filter and a rule that joins transactions decide what a step is. Undo takes back what went through this flow and leaves alone what another participant or your own code has written since.
- aa86f57: `@wireloom/plugins/clipboard`: copy, cut, paste and duplicate with `wlClipboard` on the flow, `injectClipboard()` for your buttons, and the commands `clipboard.copy`, `clipboard.cut`, `clipboard.paste` and `clipboard.duplicate` with their keys. A paste gets new ids, keeps groups and the edges inside, and is one step for undo. It works between flows and browser tabs; what comes from outside of the page is checked first.
- ac890b2: `@wireloom/plugins/helper-lines`: `wlHelperLines` on the flow lines nodes up while they are dragged or resized. Edges, centres and equal gaps snap within a tolerance in pixels of the screen, and guides show what is in line. Extents and the grid win, `Alt` switches it off as long as it is held, and only the nodes near by are looked at.
- 6601f68: Drag and drop from a palette: `wlNodeSource` and `wlDropZone` in `@wireloom/plugins/dnd`, on Pointer Events, with a preview, keyboard insertion and the command `dnd.insert`.
- 18ac87d: `@wireloom/plugins/export`: PNG and SVG pictures of the whole diagram or of the visible part, with `wlExport` on the flow and `injectExport()` for your buttons. What a picture cannot show is named in `problems`.
  
  `@wireloom/plugins/persistence`: saves a flow after its changes and restores it, with `wlPersistence` on the flow and `injectPersistence()`. Snapshots have a version and are migrated and checked before anything changes. They go to `localStorage`, IndexedDB or a storage of your own.
- c542417: Forms in nodes: `injectNodeForm()` for Signal Forms and `bindNodeForm()` for Reactive Forms edit the data of a node, one transaction per edit. `joinFieldEdits` makes one step of the undo out of what is typed into a field.
- c542417: Typed ports: `wlPorts` and `wlPort` refuse connections between types that do not fit and beyond the maximum of a port, say why, and mark the handles for a stylesheet.
- 3de08b9: `@wireloom/plugins/grouping`: groups, and collapsing them, with `wlGrouping` on the flow, `injectGrouping()` for your buttons, and the commands `group.create`, `group.dissolve`, `group.collapse` and `group.expand`. A node dropped on a group becomes its child. A collapsed node hides its children, or all that follows it along the edges, and the edges from there end at the node. What is collapsed is saved with the diagram.
- 3de08b9: `@wireloom/plugins/lasso`: selection with a free shape (`wlLasso`), which replaces the marquee or runs beside it, and freehand annotations (`wlFreehand`) that are stored as nodes.
- aa86f57: Context menus for nodes, edges, the pane and the selection, in `@wireloom/plugins/context-menu`.
- 6601f68: `@wireloom/plugins/editable-edges`: edges with control points the user can add, move and remove (`wlEditableEdges`), drawn straight, as a Catmull-Rom spline or as bezier curves. The points move along with the nodes and stay with an edge that is reconnected.
- c542417: `@wireloom/plugins/shapes`: node types for shapes, notes, annotations and text, with handles on their outlines, resizing and text that is edited in place.
- c542417: Animated node positions, edges with a travelling marker and easings, in `@wireloom/plugins/animation`.
- 25bca25: `@wireloom/plugins/ag-ui`: connects a flow to an agent that speaks AG-UI, without a transport and without a dependency. `injectAgUi()` gives the tools, the context and the diagram for the run input, runs the tool calls of the event stream, applies snapshots and JSON Patches as one transaction each, and has the run with its steps, sub-agents and interrupts as signals. What agents may see and do is what `withAgentTools()` says.
- d10e766: `@wireloom/plugins/a2ui`: diagrams in the answers of an agent that speaks A2UI. `flowCatalog()` gives the Angular renderer of A2UI a catalog with a `Flow` component: the agent describes nodes and edges as data, nodes without a place are laid out, a node can show another component of the answer, and clicks, connections, selections and moves go back as the actions the agent asked for. What an agent sends is checked and limited, and it can use only the node and edge types you register. The packages of A2UI are optional peers.
- ac890b2: `@wireloom/plugins/spatial-index`: three indexes for very large graphs, each switched on with `withSpatialIndex()`. `packedRTree` for graphs that are mostly looked at, `dynamicRTree` for crowded layouts in which nodes come and go, and `hierarchicalGrid` for large groups over small nodes. They give the answers of the default index, in the same order.

### Patch Changes

- 8bc0041: `wlLasso` finds the edges of the chosen nodes in one pass over the edges, which saves about 50 ms of about 410 ms on the release over 5,000 nodes. The selected edges are now in the order of your `edges`.
- 72124e1: `NodesState.isDeclared(id)` tells whether a node is defined by `wlNode` in a template. `changeParent()` leaves such a node alone and says so in development, instead of moving it without giving it the parent. `wlGrouping` leaves it alone too, in a flow that has nodes of both kinds.
- 72124e1: `withResizeModifiers()` adds steps to a resize, as `withDragModifiers()` does to a drag. They run before the limits of the control. The helper lines use it, so `(resize)` and `(resizeEnd)` tell the snapped size, and a snap no longer passes `minWidth`, `maxWidth`, `minHeight` or `maxHeight`.
- 72124e1: An edit by an agent follows the same rules through the agent tools and through AG-UI: which handle a new edge gets and how far a node moves.
- 967242a: An export of the whole diagram has the nodes that `levelOfDetail` shows as pictures. Their elements come back for as long as the export takes.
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
- Updated dependencies [b2fc41d]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [dee176e]
- Updated dependencies [db6160a]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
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
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [8cf9d4b]
- Updated dependencies [0f94e2e]
- Updated dependencies [2abec7d]
- Updated dependencies [3a276d9]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [967242a]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0-rc.0
  - @wireloom/core@1.0.0-rc.0
  - @wireloom/kernel@1.0.0-rc.0
