# Helper lines

`wlHelperLines` on the flow lines a node up with the nodes around it while it is dragged or resized. What comes near a line snaps to it, and thin guides show what is in line.

::sample plugins/helper-lines/editor.ts

::example helper-lines

| Snaps | To |
|---|---|
| Both edges and the centre of the node, on each axis | the edges and the centre of a node near by |
| The gap beside the node | the gap between the next two nodes in the row or column |
| The gaps on both sides of the node | each other |

The nearest place wins. Several dragged nodes snap as one box. In a resize only the sides that move snap, and the opposite side stays where it is.

## Settings

| Input | Default | Does |
|---|---|---|
| `wlHelperLines` | `true` | Switches it on and off. |
| `helperLinesTolerance` | `5` | How near an edge has to come to snap. |
| `helperLinesReach` | `400` | How far away the other node may be. |
| `helperLinesOffKey` | `'Alt'` | The key that switches it off as long as it is held. `null` for none. |

The tolerance and the reach are **pixels of the screen**, so they feel the same at every zoom. At a zoom of 0.5 a tolerance of 5 is 10 units of the flow.

A drag costs what is within the reach, and not what the diagram holds.

Put the directive on `<wl-flow-provider>` where there is one. On the flow inside of it a drag does not snap, and the flow says so in development.

Some Linux desktops move the window with `Alt` and a drag. Choose another key for them.

`--wl-helper-lines-color` on the flow gives the guides another colour. For more, style `.wl-helper-lines path`.

## What it leaves alone

- **Limits win.** A node does not leave `nodeExtent` or its parent to reach a line. A guide is shown only for what is in line where the node really is.
- **The grid wins.** With `snapToGrid` a node stays on the grid, and guides show what happens to be in line there.
- **The arrow keys** move a node by their own step, without snapping.
- **Parents and children.** A child snaps to its parent and to other nodes. A dragged parent does not snap to its own children, and a parent that grows with `expandParent` is no neighbour of the node it grows with.

## Resizing

A kept aspect ratio stays kept: one side snaps and the other one follows. When a left or upper side snaps, the children stay where they are.

- The outputs `(resize)` and `(resizeEnd)` of a control tell the size the pointer asks for. The size after the snap is the one of the node, in `nodes` or `(nodesChange)`.
- A side may pass the `minWidth`, `maxWidth`, `minHeight` or `maxHeight` of the control by up to the tolerance when a line is just behind it. Where the limit has to be exact, set the tolerance to 0.

## Assistive technology and the server

The guides are decoration: hidden from assistive technology, and the pointer goes through them. They are gone when the drag ends, also when it is cancelled. On the server there is nothing to draw.
