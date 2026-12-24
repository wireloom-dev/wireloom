# Migrate from ngx-vflow

This guide is written against the public documentation of **ngx-vflow 3.0.1**. Check names against the version you use.

The main differences: nodes and edges are plain objects and not objects of signals, and the flow has the data model of React Flow.

## Concepts

| ngx-vflow | Wireloom |
|---|---|
| `<vflow>` | `<wire-loom>` |
| `createNodes()`, `createEdges()` | plain arrays of `Node` and `Edge` in a signal |
| `point` | `position` |
| `component` on a node | `type` on the node and `[nodeTypes]` |
| `*vNode`, `*vEdge` | `<ng-template wlNodeType>`, `<ng-template wlEdgeType>` |
| `injectNode()`, `injectEdge()` | `injectNodeContext()`, `injectEdgeContext()` |
| `vHandle` with `handleType`, `handleId`, `position` | `<wl-handle type id position>`, or `wlHandle` in the headless layer |
| `vConnection` | `<ng-template wlConnectionLine>` |
| `vEdgeLabel` | `<wl-edge-label>` |
| `vDragHandle` | `dragHandle` on a node, or `wlDragHandle` in the headless layer |
| `vNoDrag`, `vNoPan`, `vNoWheel`, `vNoKeyboard` | `wlNoDrag`, `wlNoPan`, `wlNoWheel`, `wlNoKey` |
| `vResizable` | `<wl-node-resizer>` |
| `<v-node-toolbar>`, `<v-minimap>`, `vPanel` | `<wl-node-toolbar>`, `<wl-minimap>`, `<wl-panel>` |
| `connection.validator` | `[isValidConnection]` or `withGuards({ canConnect })` |
| `(connect)` | `(connect)`; with `[(edges)]` the edge is added for you |
| `(nodesChanges)`, `(edgesChanges)` | `(nodeChanges)`, `(edgeChanges)` |
| `virtualization` | `onlyRenderVisibleElements` |
| `provideVflow(withShortcuts, withAccessibility)` | `provideWireloom(withKeymap, withMessages)` |
| `viewport` signal, `fitView`, `setViewport`, `zoomTo` | `injectViewport()`, and the same methods on `injectFlow()` |
| `clientToFlowPosition` | `screenToFlowPosition` |
| `--v-*` CSS tokens | `--xy-*` CSS properties, see [Theming](/guides/theming) |

## Steps

1. Turn each node into `{ id, type, position, data }`. Signals inside a node become plain values; write them with `updateNodeData`.
2. Turn templates into `wlNodeType` templates, or components into `[nodeTypes]` entries with inputs.
3. Replace the handles.
4. Move rules for connections into `canConnect`.

::sample from-ngx-vflow.ts

## Check before you move

The alignment helper of ngx-vflow is [`wlHelperLines`](/guides/plugins-helper-lines). Wireloom has no counterpart to its lazily imported node components.
