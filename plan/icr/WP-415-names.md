# WP-415: the names of the editable edges in the glossary

Status: done
Requested by: agent-415 on 2026-12-24
Blocks: nothing

## Need
The public names of `@wireloom/plugins/editable-edges` are not in `docs/architecture/glossary.md`, which is a shared file.

## Smallest change that would work
Rows at the end of the table under "Plugins":

```md
| `WlEditableEdges`, `[wlEditableEdges]` | The directive for edges with control points the user can edit. Inputs `editableEdgeTypes`, `canEditEdge`, `edgePointLabels`. |
| `editableEdgePaths` | The edge types `editable-linear`, `editable-catmull-rom` and `editable-bezier`, for `withEdgePaths()`. |
| `linearPath`, `catmullRomPath`, `bezierPath` | The path functions behind them. |
| `carryPoints`, `EdgeEnds` | The rule for control points when an end of their edge moves, and the ends. |
| `EdgePointLabels` | The texts of the controls. |
| `AddEdgePoint`, `EdgePointRef` | The inputs of the commands `edgePoint.add`, `edgePoint.move` and `edgePoint.remove`. |
```

And under "Commands", at the end of the list of the extensions: `edgePoint.add`, `edgePoint.move`, `edgePoint.remove`, `edgePoint.focus`.

The gesture is named `edge-point`. The fourth command, `edgePoint.focus`, is for the keyboard and is no tool.

## Alternatives considered
None.

## Meanwhile
Nothing waits.

## Outcome

Accepted as proposed and applied. That `edgePoint.focus` is no tool stands until the API review of WP-310, which decides whether ADR-0017 names the exception.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
