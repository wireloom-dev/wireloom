# Edges with control points

With `wlEditableEdges` from `@wireloom/plugins/editable-edges` the user shapes an edge by hand: it goes through control points that can be added, moved and removed.

::sample plugins/editable-edges/editor.ts

::example editable-edges-points

Put `wlEditableEdges` on `<wl-flow-provider>` where there is one. On the flow inside of it, it is too late for the edge types and the keys.

## The edge types

| `type` | The line |
|---|---|
| `editable-linear` | straight from point to point |
| `editable-catmull-rom` | a smooth curve that stays close to the points |
| `editable-bezier` | leaves and enters the nodes like the default edge, with the same `pathOptions.curvature` |

The points are `pathOptions.points` of the edge, in flow coordinates and in the order from the source to the target. So they are saved and loaded with your `edges`. An edge without points is one without a detour, and gets its first one from the user.

A flow that only shows such edges needs no directive: `provideWireloom(withEdgePaths(editableEdgePaths))` draws them.

**An edge is either routed or shaped by hand.** Automatic routing writes the same field for its own edge types and would overwrite what the user did. Change the `type` to go from one to the other.

## Editing

The controls are there while the edge is the only thing selected of its kind: with two selected edges there are none.

| | Pointer | Key |
|---|---|---|
| Go to the points | select the edge | `F2` on the focused edge, then `Tab` |
| Add a point | click or drag the small ring between two points, or double click the line | `Enter` on the ring |
| Move it | drag it | arrow keys, with `Shift` four times as far |
| Remove it | double click it | `Delete` or `Backspace` |
| Give up a drag | `Escape`, or a second finger | |
| Go back to the edge | | `Escape` |

Each of these is one transaction, so with [`wlHistory`](/guides/plugins-history) one undo takes it back. The moves of an arrow key that follow each other within a second are one step, as for nodes. A drag that is given up leaves no trace.

With `snapToGrid` the points go to the grid as nodes do. The controls keep their size on the screen at every zoom, 24 pixels for a mouse and 44 for a finger. Colour them with `--wl-edge-point-color`, or by the classes `wl-edge-point-point` and `wl-edge-point-add`.

### Who may edit what

| Input | Does |
|---|---|
| `[wlEditableEdges]="false"` | No controls and no changes. The edges stay as they are drawn, and their points still go along with the nodes. |
| `canEditEdge` | Asked for each edge, returns whether its points may be edited. |
| `editableEdgeTypes` | The edge types with control points. Add yours here when you have registered a path function that draws `points`. |
| `edgePointLabels` | The texts for assistive technology, in your language. |

An edge that is hidden or cannot be selected has no controls either.

## When a node moves

**Each point keeps its offset from the end of the edge that is nearer to it**, measured in a straight line when the move begins. When both ends are as near, it is the source.

| What happens | The points |
|---|---|
| One node moves, or its parent does | those nearer to its end go along, the others stay |
| Both nodes move together | all go along, so the edge keeps its shape |
| A node is resized | go along as far as the handle does |
| The edge is reconnected | those nearer to the end that changes go along to the new one |
| The node is dragged back within one drag | are where they were |

This happens in the transaction that moves the node, whoever starts it: a drag, a layout, a command. One undo takes back both. What another participant does (origin `remote`) already has the points in it.

### In your own arrays

Changes that you write to your arrays do not go through the flow. Use the same rule there:

::sample plugins/editable-edges/reconnect.ts

## Commands

| Command | Input | Returns |
|---|---|---|
| `edgePoint.add` | `edge`, and `index` or `position` if you want | the index, `null` when it could not be added |
| `edgePoint.move` | `edge`, `index`, `position` | whether there was such a point |
| `edgePoint.remove` | `edge`, `index` | whether there was such a point |
| `edgePoint.focus` | `edge` | whether it can be edited |

The first three are [tools for an agent](/guides/agents) as well.

## Not there

- The canvas does not scroll by itself when a point is dragged to its edge. Turn the wheel while you drag.
- An edge that a template declares with `wlEdge` takes its points from there and cannot be edited.
- A change interceptor that runs later and changes a position or a size again, as the helper lines do for a resize, is not seen: the points go along with the size from before. Name `WlEditableEdges` last in the `imports` of your component, and it runs last.
