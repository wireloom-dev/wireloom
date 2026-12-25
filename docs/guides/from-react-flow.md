# Migrate from React Flow

The data model is the same: `Node`, `Edge`, `Connection`, `Viewport` and the change types keep their field names, so a saved document loads unchanged.

## Concepts

| React Flow | Wireloom |
|---|---|
| `<ReactFlow>` | `<wire-loom>` |
| Prop `foo` | Input `[foo]` |
| `onNodeClick(event, node)` | `(nodeClick)` with one object: `{ event, node }` |
| `useNodesState`, `onNodesChange`, `applyNodeChanges` | `[(nodes)]`, or `controlled` with `(nodeChanges)` |
| `onConnect` with `addEdge` | nothing with `[(edges)]`; `(connect)` in controlled mode |
| `isValidConnection`, `onBeforeDelete` | `[isValidConnection]`, `[beforeDelete]`, or `withGuards()` |
| `nodeTypes`, `edgeTypes` | `[nodeTypes]`, `[edgeTypes]`, or `<ng-template wlNodeType>` |
| `<Handle>`, `<Panel>`, `<Background>` | `<wl-handle>`, `<wl-panel>`, `<wl-background>` |
| `<MiniMap>`, `<Controls>`, `<NodeResizer>`, `<NodeToolbar>` | `<wl-minimap>`, `<wl-controls>`, `<wl-node-resizer>`, `<wl-node-toolbar>` |
| `<EdgeLabelRenderer>`, `<ViewportPortal>` | `<wl-edge-label>`, `<wl-viewport-portal>` |
| `<ReactFlowProvider>` | `<wl-flow-provider>` or `provideFlow()` |
| `useReactFlow()` | `injectFlow()` |
| `useNodes`, `useNodesData`, `useViewport`, `useConnection` | `injectNodes`, `injectNodesData`, `injectViewport`, `injectConnection` |
| `useStore(selector)` | `computed()` over the inject functions, or `injectFlowRuntime()` |
| `className="nodrag nopan"` | `wlNoDrag`, `wlNoPan`, or the same classes |
| `colorMode` | a `data-theme` on an ancestor, or `[forceColorMode]` |
| Classes `react-flow__*` | `angular-flow__*` |

The row for every prop, hook and component is in `plan/PARITY.md` of the repository.

::sample from-react-flow.ts

## What behaves differently

What your application can notice. Positions, selection and edges end up as in React Flow unless a line says so.

### Names and data

- `onError` is `(flowError)`.
- An output carries one object: `(nodeDragStop)` gives `{ event, node, nodes }`.
- `(nodeChanges)` is the changeset. `(nodesChange)` is the new array of the `nodes` model.
- Controlled mode is not inferred: choose one of the [four state modes](/guides/state-modes).
- There is no `useStore` or `useStoreApi`: use the inject functions, or `injectFlowRuntime()`.
- Change middlewares are change interceptors that see nodes and edges together.
- An edge `label` is a string or a number. For markup, use `<wl-edge-label>`.
- `domAttributes` is a flat record and takes no `on…` handlers: listen to the outputs.
- The new edge of a connection is added in every state mode but controlled.

### Changes and events

- There is no batching: each call is one transaction, and the next line reads the new state. Group calls with `transact()`.
- `updateNode` and `updateNodeData` report changes of the types `update` and `data`, not `replace`. `changeset.applyTo()` knows them; a `switch` of your own has to.
- An `add` change honours its `index`.
- A new size of a node arrives about a frame later. The first one is there before the node is painted, as in React Flow.
- `(nodeDragStart)` without a drag threshold, and `(resizeStart)`, come with the first movement, not at the press.
- A movement by your code tells `(moveStart)` too, and one to where the viewport already is tells nothing.
- A drag on the minimap is one movement by the user: one start, one end, with the event.
- Hover events come from the inside out and only when the pointer moves. A finger does not hover.
- A right click on a node tells only the menu of the node, and `(nodeDoubleClick)` also comes when the double click zooms.
- `(clickConnectEnd)` comes after `(paneClick)`.
- A click on a toolbar inside a custom node is not a click on the node.

### Selection

- Nothing is told for the empty selection at the start.
- Every marquee starts from an empty selection, and a cancelled one brings back the selection from before.
- Nodes always take the pointer, whether or not they can be selected; the class `inactive` is not written.

### Dragging and resizing

- A resize never moves nodes you did not move: with `expandParent` or `resizeDirection` they stay where they are.
- A press on a resize control that changes nothing tells no change.
- A resize whose control is removed is cancelled.
- A second finger can drag a second node. A pinch ends a drag with a stop event.
- A dragged node stays under the pointer when `translateExtent` stops the auto-pan.
- With `onlyRenderVisibleElements`, dragged nodes that leave the view lose their component, all but the one under the pointer. Keep their state in `data`.

### Connecting

- `edgesReconnectable` defaults to `false`; set it to get the anchors.
- A connection or reconnection that ends on the element it began at does not click it. A handle dragged back to itself starts no connection by clicks.
- A connection by clicks, and a reconnection, ask the validators of both handles.
- `(connect)` and `(disconnect)` of `<wl-handle>` follow the edges, also changes by your code. For what the user connects, use `(connect)` of the flow.
- A reconnection keeps the id of the edge.

### Viewport

- A flow inside an element that is scaled by CSS drags at the speed of the pointer: remove your own correction.
- The first `fitView` waits for all visible nodes; one that never gets a size holds it back.
- `fitView()` on a flow without nodes answers `false`. Switching the `fitView` input off and on does not fit again.
- With reduced motion a `duration` is ignored and animated edges stand still.

### Keyboard and accessibility

- `keyScope="element"` keeps the keys to the flow with the focus; by default every flow hears them, as in React Flow.
- Arrow keys move nodes with no modifier or with Shift. Escape on an element that is not selected does nothing.
- In a chord the case of the letter does not matter: `Shift+z` works.
- A node without `ariaLabel` is named by a text in `data.label`, else by its id. All texts come from [one table](/guides/accessibility#texts).
- After a deletion with the keyboard the focus moves to the next node or edge.
- The focus of a child node pans to its real position, and a focused edge outside the view is centred too.

Undo, clipboard, layout and more are plugins, see [Undo and redo](/guides/plugins-history) for one.
