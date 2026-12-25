# Lasso and freehand drawing

Two tools from `@wireloom/plugins/lasso`. `wlLasso` selects what a free shape goes around. `wlFreehand` draws annotations that stay in the diagram. Each is a [gesture](/guides/writing-a-gesture), and switched off it leaves the flow as it was.

::sample plugins/lasso/editor.ts

::example lasso-selection

## The lasso

A drag draws a line, which is closed from its end back to its start. On release the nodes inside are selected, with the edges attached to them. Nodes that are hidden or cannot be selected are left out, and `elementsSelectable` off means no lasso.

`lassoMode` says how it gets on with the marquee.

| `lassoMode` | The lasso takes | The marquee |
|---|---|---|
| `replace`, the default | the presses the marquee would take: a drag with the selection key, or a drag on the canvas with `selectionOnDrag` | is never asked |
| `complement` | a drag with the left button on the empty canvas | takes the drag with the selection key |

With `complement` a drag on the canvas no longer pans it. The wheel, the middle button and the pan key still do, so switch the lasso like a tool: `[wlLasso]="tool() === 'lasso'"`.

### Partly or fully inside

`selectionMode` of the flow decides, as for the marquee. With `full`, the default, the whole rectangle of a node has to be inside the shape. With `partial` it is enough that the shape overlaps it. Where a line crosses itself, what it went around twice is outside.

### Adding to the selection

A lasso replaces the selection. With the multi-selection key (Command on macOS, Control elsewhere) it adds to it, which the marquee does not do. With `replace`, hold the selection key first and then the other one.

## Freehand drawing

With `wlFreehand` on, a drag draws a stroke, over nodes and edges as well. A click draws nothing. Handles, panels, fields behind `nodrag`, the selection key and the pan key keep their meaning.

The stroke becomes a node of the type `freehand` in one step. So it is in your `nodes`, is saved and loaded with them, can be selected, moved and deleted, and one undo of `wlHistory` takes it back. Its `position`, `width` and `height` come from its points, and `data` is a [`FreehandData`](/reference/plugins-lasso#FreehandData). Only the line takes a click; what its box covers stays reachable.

`wlFreehand` brings the look of the strokes along. **A flow that shows strokes without it** needs the node type, or draws them as empty default nodes: `[nodeTypes]="freehandNodeTypes"`, or spread into your own, `{ ...freehandNodeTypes, task: TaskNode }`. The server renders strokes like other nodes.

| Input | Does |
|---|---|
| `freehandColor` | The colour of the next stroke, any CSS colour. `currentColor` by default. |
| `freehandWidth` | Its width in flow coordinates, 3 by default. It grows with the zoom, like ink on paper. |

## Giving a drawing up

Escape, a second finger, a pointer the browser takes away, switching the tool off or leaving the page ends a lasso or a stroke without a trace. The selection is the one from before and no step is made.

## Not there

- The canvas does not scroll by itself when a line reaches its edge, as it does for the marquee. Zoom out first, or turn the wheel while you draw.
- A lasso has no keyboard way. Select with the keyboard or with `selection.selectAll`, see [Accessibility](/guides/accessibility).
