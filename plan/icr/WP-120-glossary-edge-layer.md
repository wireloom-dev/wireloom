# WP-120: the members of `wlEdgeLayer` in the glossary

Status: done
Requested by: agent-120 on 2026-12-23
Blocks: nothing, the names are in the API of the primitives from now on

## Need

`EdgeLayer` says that `wlEdgeLayer` hosts a renderer, and that only the part that renders the edges knows which of them have a component or a template. So that part has to tell `wlEdgeLayer` which edges a renderer may have, and has to hear which ones it draws, to leave out their SVG. `WlEdgeLayer` has two members for it, which the glossary does not list. Two sentences of the documents should also be there for users.

## Smallest change that would work

1. `docs/architecture/glossary.md`, row `wlEdgeLayer`, `wlEdge`, add: "`#layer="wlEdgeLayer"` has `offer(ids)`, the edges a renderer may draw instead of SVG, and `drawn()`, the ids of those it draws now."
2. `docs/architecture/overview.md`, "Custom edge types", add: "A template of a type is part of the view it is written in, so all edges of the type run again when that component does, for example because it binds `[(nodes)]`. A component as an edge type runs again only for its own edge." The same is true for `wlNodeType`.

## Alternatives considered

- **An input with the ids.** The kit has `wlEdgeLayer` as a host directive under a sealed template, so nothing can bind it.
- **All edges by default.** The markup of a headless page is its own look. A renderer that drew the edges instead would replace it without being asked.

## Meanwhile

Implemented and documented in the TSDoc.

## Outcome

Accepted 2026-12-23. The sentence about templates covers nodes and edges and refers to ADR-0028.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
