# WP-024: record the names of the spatial index, and correct one criterion of US-024-05

Status: done
Requested by: agent-024 on 2026-12-23
Blocks: nothing, nice to have

## Need
1. The brief describes helpers and names only those with an upstream counterpart. Public names come from the glossary.
2. `SpatialIndex.search` takes an optional array to fill, because a renderer must not allocate per frame
   (docs/adr/proposed/WP-014-rendering-backends.md). The quality standard allows such an argument only in functions whose
   name ends in `Into`.
3. The third criterion of US-024-05 says that the handle under the pointer is preferred. The note of the brief says that
   this is not part of the search and belongs to the connect session (WP-027). Both cannot be met here.

## Smallest change that would work
1. In `docs/architecture/glossary.md`, below `SpatialIndex`: "**spatial queries** | `getNodeEntry(node)` makes the entry
   of a node (`always`: in every rectangle, for a node that is unmeasured or dragged); `getNodesInViewport`,
   `getIntersectingNodes`, `isNodeIntersecting`, `getEdgesInRect`, `getClosestHandle` ask any index."
2. In `docs/standards/quality.md`, extend the exception of "No mutation of arguments" with "and the `target` of
   `SpatialIndex.search`".
3. In the manifest, move "and the handle under the pointer is preferred" from US-024-05 to a story of WP-027.

## Alternatives considered
For 2, a separate method `searchInto`: one more method in every index of WP-420 for the same query. For 3, a `preferred`
argument of `getClosestHandle`: the session knows the handle under the pointer before it searches and needs no search then.

## Meanwhile
Everything is implemented under these names, and the third point is left to WP-027.

## Outcome

Accepted 2026-12-23. US-027-02 already held the moved half of the criterion.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
