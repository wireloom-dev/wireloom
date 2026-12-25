# WP-412: the names of the lasso package in the glossary

Status: done
Requested by: agent-412 on 2026-12-24
Blocks: nothing

## Need
The public names of `@wireloom/plugins/lasso` are not in `docs/architecture/glossary.md`, which is a shared file.

## Smallest change that would work
Rows at the end of the table under "Plugins":

```md
| `WlLasso`, `[wlLasso]` | The directive that selects with a free shape, in place of the marquee or beside it. Input `lassoMode`. |
| `LassoMode` | `replace` or `complement`. |
| `WlFreehand`, `[wlFreehand]` | The directive that draws freehand annotations. Inputs `freehandColor`, `freehandWidth`. |
| `FreehandNode`, `freehandNodeTypes` | The component of the node type `freehand`, and the map for `[nodeTypes]`. |
| `FreehandData`, `FreehandNodeType` | The data of a stroke node, and the node. |
```

The gestures are named `marquee` (a lasso that replaces it), `lasso` and `freehand`.

## Alternatives considered
None.

## Meanwhile
Nothing waits.

## Outcome

Accepted as proposed. The names are in the glossary.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
