# WP-424: names of the level of detail

Status: done
Requested by: agent-424-lod on 2026-12-24
Blocks: nothing, the branch works without it

## Need

Two rows of `docs/architecture/glossary.md` do not say what is there now.

## Smallest change that would work

In the table of the contracts:

```markdown
| `SpatialService` | The spatial indexes kept in step with the stores; visible ids and queries. `nodeFilter` leaves nodes without an element. |
```

In the table of the renderers:

```markdown
| `NodeLevelOfDetail` | Below which zoom nodes are pictures on the canvas and have no element, and the text on a picture: `below`, `label`. |
```

## Alternatives considered

`renderedNodes` or `elementFilter` for `nodeFilter`. It stands beside `visibleNodeIds` and filters exactly that.

## Meanwhile

The guide and the example use the names.

## Outcome

Both rows are in the glossary.
