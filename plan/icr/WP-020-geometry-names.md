# WP-020: put the names of the new geometry helpers in the glossary

Status: done
Requested by: agent-020 on 2026-12-23
Blocks: nothing, nice to have

## Need
The brief asks for helpers that xyflow does not have, but names none, and public names come from the glossary. The
quality standard also says that a kernel function never mutates an argument, while US-020-04 asks for variants that do.

## Smallest change that would work
In `docs/architecture/glossary.md`, add to the kernel section:

- `rectContainsPoint(rect, point)`, `rectContainsRect(outer, inner)`: containment; shared edges count as inside.
- `getDistanceToRect(point, rect)`: the distance to a rectangle, 0 inside.
- `getUnionOfRects(rects)`: the bounds of an iterable of rectangles, `null` when it is empty.
- `rectToRendererRect(rect, transform)`, `rendererRectToRect(rect, transform)`: `pointToRendererPoint` and
  `rendererPointToPoint` for a rectangle.
- `<name>Into(target, ...)`: the variant of a kernel function that writes into `target` and returns it, for hot paths.

In `docs/standards/quality.md`, extend "No mutation of arguments": "except the `target` of a function whose name ends
in `Into`".

## Alternatives considered
Keep the helpers internal: the brief asks for exports, and the primitives need them. Other names: cheap to change now,
expensive once WP-021 to WP-031 use them.

## Meanwhile
Everything is implemented under these names.

## Outcome

Accepted 2026-12-23 as proposed: glossary and quality standard updated.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
