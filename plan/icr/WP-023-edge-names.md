# WP-023: put the names of the edge helpers in the glossary

Status: done
Requested by: agent-023 on 2026-12-23
Blocks: nothing, nice to have

## Need
Public names come from the glossary. The brief asks for edge functions that xyflow does not have and names few of them.

## Smallest change that would work
In `docs/architecture/glossary.md`, after "geometry helpers", add a row "edge helpers", without an upstream counterpart:

- `groupEdgesByZ(edges)`: edge ids by stacking order, from low to high.
- `describeMarker(marker)`, `MarkerDescription`: what to draw for a marker, `null` for an unknown type.
- `edgePaths`: the built-in path functions by edge type.
- `getPathBounds(path)`, `getPointAtFraction(path, fraction)`, `getNearestPointOnPath(path, position)`,
  `samplePath(path, maxError)`: a path measured without a DOM.
- `EdgeZIndexNode`: the fields of a node that `getElevatedEdgeZIndex` reads.

## Alternatives considered
Keep them internal: the brief asks for exports, and the edge layer and the renderers need them.

## Meanwhile
Everything is implemented under these names. Most of them were in the stubs of WP-006 already.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
