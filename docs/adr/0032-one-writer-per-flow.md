# ADR-0032: One writer per flow writes the elements of nodes and edges

Status: Accepted · Date: 2026-12-24 · Concerns: [ADR-0013](0013-entity-signal-store.md), [ADR-0023](0023-edge-layer.md), [ADR-0028](0028-refresh-of-custom-views.md)

## Context

The owner wants the speed of React Flow or better with the default options. Most updates were there. The first render, the replacement of a document and the selection of everything were not: 1.2 to 1.6 times React Flow.

An ablation took one thing after the other out of the first render of 1000 nodes (main thread time in milliseconds; React Flow 269, the library 386):

| Taken out | Saves |
|---|---|
| The second pass, after the nodes are measured | 73 to 104 |
| The component of the application in each node, made with `createComponent()` | 65 to 84 |
| Components for edges | 55 to 91 |
| The providers of a node | 20 to 51 |
| The registry of the handles | 19 to 44 |
| All of it | 178 |

Making an element was not the main cost. Each node had two effects and each edge one; each was made, linked to what it reads, run, and run again after the measurement.

## Decision

- **The state says what has changed, and one effect per flow writes it.** `NodesState.takeWrites()` and `EdgesState.takeWrites()` hand out the ids since the last pass; `FlowWriter` runs the functions registered for them. Nothing compares all nodes: dragging one of 5000 writes one node and its edges.
- **It is the only way.** `wlNodeView` writes through it, so headless applications have the same gain, and the kit adds its classes and attributes with `WlNodeView.alsoWrite()`. The effects in the elements are gone.
- **An element is written when it is made**, in the change detection that makes it, on the server too. The pass is for what changes later.
- **An option that all elements follow** is one signal: `FlowWriter.follow()` writes all nodes or all edges when it has another value.
- **What has gone or is hidden is written after the templates**, in one render hook for all of it, because its element has mostly gone by then.
- **A pass sees no draft.** While `transact()` puts its changes together, nothing is handed out.
- **A write that throws** reaches the `ErrorHandler`, and the others go on.
- **Who does not follow gets no signal.** A geometry or the end points read outside of a reactive context are computed and kept as plain values. `injectNodeContext()`, `wlEdgeView.path` and the like make their signals when somebody reads them.

## Consequences

- A function given to `alsoWrite()` or `write()` follows nothing. It runs when its node or edge has changed; a signal of its own needs an effect of its own, or `follow()`.
- Whoever adds a field to the state that changes how an element looks has to log it. `flow-writer.spec.ts` counts the writes.
- `endpoints`, `path` and `labelPosition` of `wlEdgeView` are getters. In a template nothing changes.
- 1,830 B more in `primitives`, and 2,700 B in `application`.

Main thread time per step in milliseconds, all scenarios of `e2e/bench` with the default options, the ratio to React Flow in brackets. "Before" is `main` at `aea4c2b`. Median of 17 pages per side at 1000 nodes and of 8 or 9 at 5000, production builds in Chromium, on a machine kept free of other builds and tests; the sides took turns in random order.

| | React Flow | Before | After |
|---|---|---|---|
| First render, 1000 nodes | 262 | 422 (1.61) | 348 (1.33) |
| First render, 5000 nodes | 1076 | 1647 (1.53) | 1289 (1.20) |
| Replace all nodes, 1000 | 199 | 304 (1.53) | 241 (1.21) |
| Replace all nodes, 5000 | 1247 | 1521 (1.22) | 1213 (0.97) |
| Select all, 1000 | 62.6 | 76.4 (1.22) | 56.4 (0.90) |
| Select all, 5000 | 328 | 406 (1.24) | 294 (0.90) |
| Update the data of one node, 1000 | 12.9 | 11.7 (0.91) | 11.5 (0.90) |
| Update the data of one node, 5000 | 65.5 | 59.0 (0.90) | 61.9 (0.95) |
| Drag one node, 1000 | 12.7 | 10.1 (0.80) | 10.2 (0.80) |
| Drag one node, 5000 | 88.5 | 52.7 (0.60) | 52.0 (0.59) |
| Drag a selection, 1000 | 17.6 | 16.8 (0.95) | 15.2 (0.86) |
| Drag a selection, 5000 | 101 | 59.5 (0.59) | 57.8 (0.57) |
| Drag a parent, 1000 | 60.7 | 49.3 (0.81) | 38.3 (0.63) |
| Drag a parent, 5000 | 118 | 91.6 (0.78) | 80.1 (0.68) |
| Pan, 1000 | 18.8 | 14.9 (0.79) | 15.0 (0.80) |
| Pan, 5000 | 101 | 79.6 (0.79) | 79.2 (0.78) |
| Zoom, 1000 | 17.1 | 17.0 (0.99) | 17.1 (1.00) |
| Zoom, 5000 | 88.9 | 86.0 (0.97) | 84.0 (0.95) |
| Connect, 1000 | 8.6 | 5.6 (0.65) | 5.4 (0.63) |
| Connect, 5000 | 42.0 | 21.9 (0.52) | 22.9 (0.55) |
| Marquee, 1000 | 15.0 | 16.0 (1.06) | 15.3 (1.02) |
| Marquee, 5000 | 75.9 | 77.9 (1.03) | 74.7 (0.98) |

Left out are nine pages, three of each side: dragging one node, a selection and a parent at 5000 nodes in the fourth round. Another program ran on the machine for half a minute then. The samples have no times of their own; which ones it met follows from the time the results were written and from how long each scenario takes. They were chosen by the time only, and with them the ratios are the same to 0.01.

**Still above 1.0** are the first render (1.33 and 1.20), replacing 1000 nodes (1.21) and the marquee with 1000 nodes (1.02). Zooming 1000 nodes is level with React Flow.

One flow with 1000 nodes, milliseconds until the calls return, as in [ADR-0031](0031-when-both-write.md): median of nine calls (one loop and one transaction) in each of ten pages, lower quartile of the pages. The machine was busy with other work here, so these are rougher than the table above. In the last row it is the longest task when an answer of ELK moves 5000 nodes at once (`auto-layout-large` with `duration: 0`), median of four pages.

| | Before | After |
|---|---|---|
| One `updateNode()` | 0.4 | 0.3 |
| Two in one handler | 1.0 | 0.8 |
| A loop of 1000 | 42 | 36 |
| `transact()` around 1000 | 108 | 61 |
| A layout of 5000 nodes arrives | 306 | 230 |

**What blocks 1.0.** The first render makes about 7,000 function calls per node with its two handles and its edge: 71 % in Angular (views, dependency injection, bindings), 20 % in its signals and 9 % here. The number is the same with 400 and with 1600 nodes, so nothing walks the flow for each node. `createComponent()` makes a new template description for every call, about 35 ms per 1000 nodes, and Angular offers no other way to render a component that is only known at run time.

## Alternatives considered

- **Compare all nodes in each pass.** It is simpler, and the prototype did it. But then dragging one of 5000 nodes looks at all of them, for every move.
- **A fast path in the kit only.** Two ways to draw a node, and headless applications would be slower than the kit.
- **WebAssembly or WebGL.** The time goes into elements and views, which neither makes faster. A canvas for the edges is there as an option ([ADR-0023](0023-edge-layer.md)).
- Built, measured and dropped, because nothing was gained that could be measured:
  - one class for `Handle` and `WlHandle`;
  - measuring in the frame that rendered instead of the next one;
  - plain edges without a component, as a view of the list;
  - writing new elements in the pass instead of when they are made. This one was slower.
