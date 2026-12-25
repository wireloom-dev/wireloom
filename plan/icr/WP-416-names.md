# WP-416: the names of the shapes package in the glossary

Status: done
Requested by: agent-416 on 2026-12-24
Blocks: nothing

## Need
The public names of `@wireloom/plugins/shapes` are not in `docs/architecture/glossary.md`, which is a shared file.

## Smallest change that would work
Rows at the end of the table under "Plugins":

| Name | Meaning |
|---|---|
| `ShapeNode`, `shapeNodeTypes` | The one component of the shape, note, annotation and text nodes, and the map for `[nodeTypes]`. |
| `ShapeType` | `rectangle`, `rounded`, `stadium`, `ellipse`, `diamond`, `hexagon`, `parallelogram`, `triangle`, `cylinder`, `note`, `annotation` or `text`. |
| `ShapeData`, `ShapeNodeType` | The data of a shape node, and the node. |
| `shapeOutline`, `ShapeOutline`, `ShapeAnchor` | The pure function for the path, the handles and the box of the text of a shape, and what it returns. |
| `shapeHandles` | The handles of a shape as `Node.handles`, for edges in the server's HTML. |
| `provideShapeLabels`, `ShapeLabels` | The texts for assistive technology. |

The command is `shapes.editText`, its gesture `shapes-text`, and the label of the transaction of an edit `shapes.text`.

## Alternatives considered
None.

## Meanwhile
Nothing waits.

## Outcome

Accepted as proposed; the names are in the glossary. Enter edits the text of a shape and Space selects it: right for a node whose main purpose is its text, and the guide says so.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
