# WP-313: the canvas renderer takes its names from the message table

Status: done
Requested by: agent-313 on 2026-12-24
Blocks: nothing. `packages/renderers/**` belongs to WP-422

## Need

`packages/renderers/canvas/canvas-edge-parts.ts` writes "Edge from a to b" and `aria-roledescription="edge"` in
English, twice. In the kit both come from the message table since WP-313, so an application that translates its texts
gets English names back as soon as it draws its edges on the canvas (WCAG 3.1.2).

## Smallest change that would work

In both places, with `messages = inject(FlowAnnouncer).messages` in the injection context of the renderer:

- the name: `messages()['edge.ariaLabel']({ id, source, target })`, only where the edge has no `ariaLabel`;
- the role description: `messages()['edge.ariaRoleDescription']`.

The entry `renderers-canvas` has 78 B left (9,922 of 10,000). Reading two messages costs about 40 B; not measured.

## Alternatives considered

A shared function in the primitives for the name of an edge: `primitives` has 17 B left.

## Meanwhile

The guide says that the names of edges on the canvas are English unless the edge has an `ariaLabel`.

## Outcome

Accepted. It is done with the level of detail of the renderers (`WP-424`), which works in the same files.

Done with the level of detail.
