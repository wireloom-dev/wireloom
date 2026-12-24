# Animation

`@wireloom/plugins/animation` moves nodes to new places over time, sends markers along edges and has easings for both and for the viewport. Everything runs on the `FlowClock` of the flow, respects `prefers-reduced-motion` and does nothing on a server.

## Nodes

`injectNodeAnimation()` works where `injectFlow()` does. `animateNodes()` takes ids with positions, so a list of nodes from a layout can be passed as it is.

::sample plugins/animation/arrange.ts

The whole animation is one transaction, so it is one undo step. The promise says whether every node of the call arrived.

| While nodes are on their way | What happens |
|---|---|
| another `animateNodes()` | joins the transaction. A node it names goes on from where it is to the new target, and the first promise is `false`; the other nodes keep their way and their time |
| `cancel()` | every node goes back to where it was, nothing is committed |
| somebody drags, resizes, replaces or deletes one of them | all are put at their targets and committed, then the other change is applied. Undo takes back the change first and the animation second |
| undo | the animation is taken back |
| the application removes one from its array | it is left out, the others go on |
| the last component that called is destroyed | all are put at their targets |
| the flow ends first | nothing more is written, the promise is `false` |

Selecting a node or changing its data stops nothing. A node somebody is dragging when you call is left alone.

In a `controlled` flow each step arrives at `(nodeChanges)`, and your application applies it. There is nothing to undo then, as for every other change.

With a duration of 0, or with `prefers-reduced-motion`, the nodes are moved at once. If the person asks for less motion on the way, the nodes arrive at once.

## Easings

`easeLinear`, `easeCubicIn`, `easeCubicOut`, `easeSineInOut` and `easeBackOut`, and `easeCubicInOut` of the kernel, which is the default. The transitions of the viewport take them too:

::sample plugins/animation/zoom.ts

The library does not shorten a viewport transition you ask for by itself, so read `reducedMotion` as above.

## Edges

`AnimatedEdge` is an edge type with a dot that travels from the source to the target.

Give the flow `{ animated: AnimatedEdge }` as its `edgeTypes`, and an edge the `type` `animated`.

In `data` of an edge, `shape` picks the line (`default`, `straight`, `step`, `smoothstep`, `simplebezier`), `duration` the milliseconds for one way (2000, 0 to stand still) and `radius` the size of the dot (4). Its colour is `--wl-edge-marker-color`.

For a marker of your own, put `[wlAlongPath]` on any SVG element inside your edge type. Draw the element around the origin; it is turned into the direction of the path.

::sample plugins/animation/traffic.ts

The markers of a flow share one frame, which writes their `transform` and nothing else, so no change detection runs. Edges out of view do not move, and with none in view no frame is asked for. On a server, and with `prefers-reduced-motion`, a marker stands in the middle of its edge.
