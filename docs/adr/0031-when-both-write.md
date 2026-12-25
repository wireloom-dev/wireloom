# ADR-0031: When the application and the flow both write an array, neither write is lost

Status: Accepted · Date: 2026-12-24 · Concerns: [ADR-0006](0006-state-modes.md), [ADR-0015](0015-commands-transactions-interceptors.md), [the request of WP-335](../../plan/icr/WP-335-click-write-lost.md)

## Context

With `[(nodes)]="nodes"` the flow has the array of the application from the last render. When the application writes its signal and the flow makes a transaction before the next render, the flow computes the new array from the old one and writes it back: the write of the application is gone. A button in a node does that, because the same click selects the node. So do a write followed by `flow.addNodes()`, a guard, `(nodeChanges)`, `(nodeDragStart)`, `(nodeDrag)`, an effect, and a write right before a key.

React Flow loses none of these: `onNodesChange` applies its changes in a functional update, `setNodes(nodes => …)`, and `setNodes()` and `updateNode()` of the instance wait in a queue that runs after the render. A binding of Angular offers no functional update: the flow gets a value and hands back a value, and does not see the signal. In exchange, an Angular application can read its signal on the line after a call and find the change there, which React cannot do. Applications rely on it, for instance with `(nodeDragStop)="save(nodes())"`.

## Decision

- **Before the flow reads the array for a change, and before it writes it back, the application is rendered** with `ApplicationRef.tick()`. That brings in what the application has written, whatever lies between its signal and the flow: other components, a store, a `computed`. The write-back stays synchronous.
- A pointer move does not render. While something is dragged, the array is written back once per frame, and the render comes before that.
- **Where nothing can be rendered, the write-back waits** for the end of the render that runs, or for the next one. An array that comes in meanwhile gets the changes of the flow again on top. That is the case in an effect, a render hook and an event that is told while rendering, and after 40 renders without a task or a frame of the browser in between.
- After a render Angular schedules the next one as a microtask. Code that writes and awaits in turns would never leave that state, and in development Angular throws NG0103 after 100 of them. So the service renders once more in a microtask of its own, which takes Angular back to its normal schedule before the code after the `await` goes on.
- In a render hook every array that is written back makes a round of the render that runs, because whoever hears of it may write the next one. Angular allows ten rounds, so after four arrays the rest waits for another render, which follows in a microtask, before the browser paints. Without that a page that creates 20 flows at once ended in NG0103, as every flow writes back the measured sizes of its nodes (WP-310).
- A transaction is one unit: nothing is rendered while it is put together or applied, also when flows call each other.
- Arrays given as a writable signal of the application itself (`connectArray()`) are never behind, so nothing is rendered for them. A `model()` is behind like an input. On the server nothing is rendered either: it renders once.

One service does this: `WriteBack` in `utils/write-back.ts`. The states of the nodes and edges tell it what to write, and keep what is unwritten.

**This file is the one exception to the ban on `ApplicationRef.tick()`** in [the quality standard](../standards/quality.md). The ban is there so that nobody hides a value that should be a signal behind a manual check. Here the value is a signal, but it lies on the other side of a template binding, and Angular has no other way to let it come in. The lint rule allows the import in this file only.

## Consequences

- Code of the application runs in the middle of a call of the flow. An error in a template, an effect or a hook goes to the `ErrorHandler` and does not come out of the call, which does its work. A call of the flow from an effect or a hook is applied before the call it interrupts, and its write-back waits, so nothing recurses.
- Effects and render hooks of the application may run in the middle of a handler that calls the flow, once per call.
- `(selectionChange)` is told after a render. A render from here is in the middle of something, so it waits for the next one of the browser: it still comes after `(nodeClick)` and `(delete)`, as in React Flow, and `selection.clear(); selection.replace(…)` tells it once. That can be one frame later than before, so a test waits with `whenStable()` and not for one frame. An output of the runtime that is told after a render has to go through `WriteBack.tell()`. The conformance suite found this.
- After many calls in one task the array of the application follows with the next render. The number is no promise: the rule for applications is that a handler can read its array after a call, and that a loop belongs in `transact()`.
- When a write waits, a function given to `updateNode()` or `setNodes()` has seen the elements as they were at the call. Where both write the same field, the flow wins then.
- About 770 B in the budget `application`.

Measured in Chromium with production builds, on a machine that was busy with other work.

One flow with 1000 nodes, milliseconds until the calls return, median of nine pages. The render is in it now; before, it came later.

| | Before | After |
|---|---|---|
| One `updateNode()` | 0.4 | 0.7 |
| Two in one handler | 0.4 | 1.0 |
| A loop of 1000 | 44 | 69 |
| A loop of 1000 with an `await` after each | 34 | 39 |
| `transact()` around 1000 | 61 | 126 |

Script per pointer move in milliseconds, from `e2e/bench`, the medians of two runs of three pages each. The differences are not larger than the ones between two runs of the same build.

| | Before | After |
|---|---|---|
| Drag one of 1000 nodes | 1.8, 1.4 | 1.4, 1.1 |
| Drag one of 5000 nodes | 2.3, 3.1 | 2.6, 2.1 |
| Pan, 1000 nodes | 0.6, 0.6 | 0.6, 0.5 |
| Pan, 5000 nodes | 0.5, 0.5 | 0.7, 0.5 |
| Marquee, 1000 nodes | 3.6, 4.3 | 4.9, 4.4 |
| Marquee, 5000 nodes | 16.2, 15.9 | 16.5, 16.3 |

## Alternatives considered

- **Always wait for the render, and apply the changes on top.** One mechanism, no render from here and no exception to the standard. It loses because an application that saves its array in the same handler, `(nodeDragStop)="save(nodes())"`, in `(delete)` or on the line after `flow.addNodes()`, would save the old state: the lost write would only move to another place, without an error. It is what happens where nothing can be rendered, and only there.
- **`ChangeDetectorRef.detectChanges()`** renders too little (the view of the flow, not the ones above it that pass the array) and is not allowed here.
- **Finding the signal behind the binding** through `setPostSignalSetFn` or the compiled listener: private API of Angular, global, and blind to a store or an event handler.
- **Changing the emitted array in place** later: a snapshot the application has kept would change with it.
- **A binding that takes the signal itself**, such as `[nodesSignal]="nodes"`: no help for `[(nodes)]`, which is what everybody writes.
- **Telling applications to write through `injectFlow()` only**: `[(nodes)]` invites the other way.
