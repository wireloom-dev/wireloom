# Migrate from Foblex Flow

This guide is written against the public documentation of **Foblex Flow 19.5.0**. Check names against the version you use.

Both libraries let your template be the diagram and your application own the state. So the closest target is the [declarative mode](/guides/authoring-modes) of the headless layer. The biggest change: an edge connects node ids, and a handle is named within its node, not by a global connector id.

## Concepts

| Foblex Flow | Wireloom |
|---|---|
| `f-flow`, `f-canvas` | `wlFlow` with `wlPane` and `wlViewport` |
| `fNode` with `fNodeId` | `wlNode` with `[id]` |
| `fNodePosition` | `[(position)]` |
| `fNodeParentId` | `parentId` |
| `fDragHandle` | `wlDragHandle` |
| `fConnector` with `fConnectorType`, `fConnectorId` | `wlHandle` with `type`, `id` |
| `f-connection` with `fSourceId`, `fTargetId` | `wlEdge` with `source`, `sourceHandle`, `target`, `targetHandle` |
| `f-connection-for-create` | `wlConnectionLine` |
| `(fMoveNodes)` | `(positionChange)` of a node, or `(nodeDragStop)` |
| `(fCreateConnection)` | `(connect)` |
| `(fReassignConnection)` | `(reconnect)`, with `edgesReconnectable` and `wlReconnectAnchor` |
| `(fSelectionChange)` | `(selectionChange)` |
| `fCanBeConnectedTo`, `fConnectorCategory` | a `canConnect` guard |
| `fGroup` | a node with children (`parentId`) |
| `f-selection-area` | the marquee, on by default with the selection key |
| `f-minimap`, `f-background` | `<wl-minimap>`, `<wl-background>` of the kit |
| `fZoom`, `fitToScreen` | zoom is built in; `fitView()`, `zoomIn()`, `zoomOut()` |
| `withFlowState()` undo and redo | `wlHistory` of `@wireloom/plugins/history`, see [Undo and redo](/guides/plugins-history) |

## Steps

1. Replace `f-flow` and `f-canvas` with the three flow directives.
2. Give each node an `id` and bind its position two-way.
3. Turn connectors into handles, and connections into `wlEdge` with the ids of their nodes. You draw the path from `edge.path()`.
4. Import `@wireloom/primitives/styles/primitives.css` and keep your own CSS.

::sample from-foblex.ts

## Check before you move

Connection waypoints are [edges with control points](/guides/plugins-editable-edges), a plugin. There is no counterpart to rotating a node.
