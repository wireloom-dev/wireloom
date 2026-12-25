# Writing a plugin

A plugin adds something to a flow from outside: undo, guides, a layout. The flow does not know about it, and an application that does not import it pays nothing. Everything on this page is public API, and the plugins of this library are written with the same.

Each sample is one seam. They are small on purpose; copy the shape, not the feature.

## A directive or a feature

| Write | When | Used as |
|---|---|---|
| A directive | the plugin belongs to one flow, has inputs, or is switched on and off | an attribute on the flow |
| A feature | it should count for a route or the whole application | an entry in `provideWireloom()` |

A directive on the element of the flow is in the injector of the flow. `injectFlow()` gives it the instance for applications, and [`injectFlowRuntime()`](/reference/primitives#injectFlowRuntime) the services behind it. What it registers, it takes away in `DestroyRef.onDestroy`.

## Providers and `<wl-flow-provider>`

A directive may also **provide**: keys, a drag modifier, a path function, an edge layer. Inside `<wl-flow-provider>` it is the provider that makes the services of the flow, so a directive on `<wire-loom>` comes too late, and what it provides is ignored. Two rules follow:

- Name `wl-flow-provider` in the selector of a directive that provides something.
- Put the directive on `<wl-flow-provider>` where there is one, and on the flow where there is none.

What a directive only registers with `injectFlowRuntime()` works in both places.

## React to committed transactions

The event `transaction` comes once for each finished step: a whole drag is one. It has the changes, an `inverse` that takes them back, and in `meta` the origin and the label. Undo needs no more than that. Commit what you undo with the origin `history`, so that neither you nor a collaboration plugin records it again. What your plugin only computes from the rest of the state, such as the way of an edge around nodes, gets the origin `derived`: undo leaves it out, because it is computed again.

::sample plugins/history.ts

The event `transactionFrame` comes for each frame of a gesture that still runs.

## A feature for every flow

A feature is an object with `providers`. `provideFlowBehavior()` runs a function once for each flow, in its injection context. Take the time from `clock` of the runtime and not from the browser: it stands still on the server, and a test can turn it.

::sample plugins/autosave.ts

## A command with a key and a tool

A command has an id with the name of your plugin in front, and `execute`. Bind a key to it, and a button or a menu can run it as well. With `tool`, a description and a schema, an [agent](/guides/agents) can call it too, with the same guards and as one step.

::sample plugins/align.ts

A directive brings its keys with `provideFlowKeys()` in its providers. The application can then rebind them with `withKeymap()`; what `keymap.bind()` binds while the flow runs is stronger than both.

## A gesture

A gesture asks for a press and gets it or not; it never listens on its own. Everything it changes goes into one live transaction, which `cancel` rolls back. [Writing a gesture](/guides/writing-a-gesture) has the interface. As a directive it can be switched:

::sample plugins/draw-node.ts

Without a switch, `provideFlowGesture(DrawNode)` or `withGestures(DrawNode)` is enough.

## A guard and an interceptor

A guard decides about an action before it starts. An interceptor sees every transaction before the application does, each frame of a drag too, and passes on what it wants to `next`. It can also add changes, which become part of the same step.

::sample plugins/locks.ts

`canConnect` only says yes or no. A plugin that knows a reason keeps it in a signal of its own.

## A drag modifier

It gets the positions the dragged nodes would have and returns the ones they shall have. It runs in every frame, so ask `spatial` for what is near.

::sample plugins/snap.ts

A resize has no modifiers. Change it in an interceptor, where `meta.gesture` is `resize`.

`withResizeModifiers()` is the same for a resize: a function takes the rectangle a node would get and returns the one to use. The limits of the control and the extents hold for the result.

## An edge path function

A path function draws an edge type without a component. The picture, the hit test and every edge layer call the same function and keep what it returned until its parameters change. So it must depend on its parameters alone, never on other nodes. What else has an influence goes into `pathOptions.points` of the edge, written by an interceptor in the step that causes it:

::sample plugins/detour.ts

The built-in edge types ignore `points`.

## A node type

A plugin whose nodes have a look of their own puts it into the providers of its directive: `providers: [provideNodeTypes({ sticker: StickerNode })]`, from `@wireloom/core`. The nodes have it from the first render on, and an application can still replace it with `[nodeTypes]` or `wlNodeType`.

## A layer in the viewport

`wlPortal` renders a template into a layer of the flow: `viewport-back`, `viewport-front`, `edge-labels`. It is there on the server and is taken over by hydration. A directive makes a component for it:

::sample plugins/selection-frame.ts

Mark a part people can grab with `runtime.elements.register(element, { kind: 'custom', name, id })`; a gesture finds it in `sample.target.part`. With `selectsEdge: true` and the id of an edge, a click on the part selects the edge. For fields and buttons there are `wlNoDrag`, `wlNoPan`, `wlNoWheel` and `wlNoKey`.

## An edge layer

An edge layer draws the edges it accepts on one canvas. The others stay SVG, and the server always renders SVG. The scene has the curves as numbers; what is under the pointer is not the business of a layer.

::sample plugins/canvas-lines.ts

## A spatial index

The flow finds nodes, handles and edges through a `SpatialIndex`. `withSpatialIndex()` takes a function that makes one, and the flow calls it for each of the three.

::sample plugins/counted-index.ts

Keep the objects you are given as entries, and give them back from `entries()` in the order they came in.

[Spatial indexes](/guides/plugins-spatial-index) has three that are ready to use.

## Packages and workers

- An extension of this repository imports `@wireloom/kernel`, `@wireloom/primitives` and `@wireloom/core` by their entry points, and nothing by a path inside them. The lint fails on anything else.
- A library that an extension needs is an **optional peer dependency** of its package. The application installs it.
- A built library does not carry the file of a worker along. Take a function that makes the worker as an option, and let the application write `new Worker(new URL('./layout.worker', import.meta.url), { type: 'module' })`.

## Testing

`provideWireloomTesting()` gives nodes a size without a browser and a clock that waits for the test; `FlowHarness` drags, connects and presses keys. See [Testing](/guides/testing).
