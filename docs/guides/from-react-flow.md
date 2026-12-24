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

## Intentional differences

| React Flow | Here |
|---|---|
| `onError` | `(flowError)` |
| Controlled mode inferred from the props | [Four explicit state modes](/guides/state-modes) |
| `edgesReconnectable` defaults to `true` | defaults to `false`; set it to get the anchors |
| Programmatic updates are queued and batched | each call is one transaction; group with `transact()` |
| Change middlewares for nodes and edges | change interceptors that see both |
| `useStore`, `useStoreApi` | the inject functions and `injectFlowRuntime()` |
| Pan to a focused child node uses its relative position | uses its absolute position |
| A node that cannot be selected or dragged and has no handler ignores the pointer | nodes always take the pointer |
| An `add` change ignores `index` | `index` is honoured |
| A resize with `expandParent` can move children | nodes stay where they are |
| A cancelled marquee keeps following the pointer | it ends and the selection from before returns |
| A second marquee can select nothing | every marquee starts from an empty selection |
