# WP-029: names of the resize session, and its differences from upstream

Status: done
Requested by: agent-029 on 2026-12-23
Blocks: nothing, nice to have

## Need
1. The brief names no public symbol besides the session. Public names come from the glossary.
2. The session differs from upstream in three places, see `docs/adr/proposed/WP-029-resize-differences.md`. A deviation is
   listed in `public-api.md`, and `differential` takes a `deviation` only with the number of an accepted ADR.

## Smallest change that would work
1. In `docs/architecture/glossary.md`, below **connect session**: "**resize session** | `resizeSession`, started with a
   `ResizeInput`: a press on one of the eight controls of a node. `resizeNode(input, context)` is a whole resize by one
   step without a pointer, for the arrow keys."
2. Accept or decline the proposed decision. When accepted, one row in the table "Deviations from upstream" of
   `docs/architecture/public-api.md`: "Resizing a node with `expandParent` or `resizeDirection` can move it or its
   children along | Nodes stay where they are | A coordinate of 0 counts, a parent grows around the real rectangle, and an
   excluded axis does not move."

## Alternatives considered
For 2, copying upstream: US-029-03 is then not met.

## Meanwhile
Everything is implemented under these names and with these differences.

## Outcome

Accepted 2026-12-23. The proposed decision is ADR-0027.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
