# The composition API

## Inject functions

Each React Flow hook has an `inject…()` function that returns signals. They work wherever Angular allows `inject()` inside a flow: nodes, edges, panels, directives on the flow element, and services provided there.

| Function | Gives |
|---|---|
| `injectFlow()` | the flow instance |
| `injectNodes()`, `injectEdges()` | all nodes or edges |
| `injectNodesData(ids)` | only the data of some nodes |
| `injectViewport()` | the viewport |
| `injectConnection()` | the connection being made |
| `injectNodeContext()`, `injectEdgeContext()` | the node or edge the caller is in |
| `injectFlowCommands()` | run commands |
| `injectFlowEvent(name, handler)` | a subscription that ends with the caller |

A component outside `<wire-loom>` needs `provideFlow()` on a shared parent, or `<wl-flow-provider>` around both.

::sample selection-panel.ts

## Directives on the flow

A feature for any flow is a directive with a selector such as `[wlFlow][appAutosave], wire-loom[appAutosave]`. It injects the flow and needs no change to the library.

## Host directives

Every behaviour is a standalone directive, so a component can take it on: `hostDirectives: [WlNoDrag, WlNoPan]`, or `WlNode` to be a node by declaration.

## Providers

`provideWireloom()` with `withDefaults`, `withKeymap`, `withGuards`, `withCommands`, `withGestures`, `withEdgePaths`, `withMessages` and others configures an application, a route or one component. A level adds to its parent or overrides it. `provideNodeBehavior()` runs a function for every node, in the context of that node.

## Live

::example provider
