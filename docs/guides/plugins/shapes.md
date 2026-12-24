# Shapes, notes and text

`@wireloom/plugins/shapes` has node types for flowcharts and for comments inside a diagram. Each is drawn as SVG, has its handles on its outline, can be resized while it is selected, and has text you can edit where it stands.

::sample plugins/shapes/editor.ts

::example shapes-flowchart

## The types

`[nodeTypes]="shapeNodeTypes"` registers them all. To keep your own types too, spread it: `{ ...shapeNodeTypes, task: TaskNode }`.

| `type` | Drawn as |
|---|---|
| `rectangle`, `rounded`, `stadium`, `ellipse` | the shape of the name |
| `diamond`, `hexagon`, `parallelogram`, `triangle`, `cylinder` | the shape of the name |
| `note` | a sheet with a folded corner |
| `annotation` | text behind a bracket, with one handle |
| `text` | text alone, without an outline and without handles |

## Handles

A shape has the handles `top`, `right`, `bottom` and `left`, which are also their ids. Edges end at `top` and `left` and start at `right` and `bottom`; with `connectionMode="loose"` any handle does both. On a parallelogram or a triangle a handle is where the outline is, which is not the middle of the side of the box. An annotation has the one handle `left`.

## Size

A shape is as large as `width` and `height` of its node, or `initialWidth` and `initialHeight`, or 150 by 80 (a note 150 by 100, an annotation 150 by 50, a text 150 by 40). Size it with these fields: a size from `style` is not seen by the outline.

Selected, it shows the [resizer](/guides/custom-nodes) of the kit, with a smallest size of 24 by 24.

## Data

Every field of [`ShapeData`](/reference/plugins-shapes#ShapeData) may be missing.

| Field | Does |
|---|---|
| `label` | The text. It is shown as written, never as HTML. |
| `fill`, `stroke`, `strokeWidth` | The inside, the line and its width. |
| `color` | The text. |

Without colours a shape follows the theme, in light and dark. The variables `--wl-shape-stroke-color` and `--wl-note-background-color` change the line and the paper of notes for all. A `fill` of your own does not change the colour of the text: give a `color` that can be read on it in both schemes.

## Editing text

A double click on the shape, or Enter or F2 while the node has the focus, opens a text field. Leaving it, or Ctrl+Enter (Command+Enter), keeps the text; Escape gives it up. One edit is one transaction, labelled `shapes.text`, so one undo of `wlHistory` takes it back. While the field is open no key of the flow acts, and a drag in it selects text and does not move the node.

On a shape Enter edits and no longer selects the node; Space still selects it. The command `shapes.editText` opens the field from a button or a menu. It does not change text, and neither does an agent that calls it: an agent writes `data.label` with `nodes.update`.

## Read-only flows

Text is edited, and a node resized, only while the node is draggable or selectable. In a flow that is locked, with `[nodesDraggable]="false"` and `[elementsSelectable]="false"`, neither is possible; the lock button of `<wl-controls>` does that. For one node set `draggable: false` and `selectable: false` on it. A field that is open closes without a change when this happens.

## The server

The outlines, the texts and the places of the handles are in the server's HTML at the size of the node. Edges are there when the nodes have `handles`, as for any node: `shapeHandles(type, width, height)` makes them. In the browser the measured handles take their place, so they need no update when a node is resized.

## For your own shapes

`shapeOutline(type, width, height)` is the pure function behind the picture: the path, the places of the handles and the box of the text. `provideShapeLabels({ textField })` names the text field for assistive technology in your language.
