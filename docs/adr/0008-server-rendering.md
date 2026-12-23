# ADR-0008: Server rendering from signals; input and measurement attach after hydration

Status: Accepted · Date: 2026-12-05 · Wording updated 2026-12-23 for the engine of [ADR-0011](0011-angular-native-engine.md)

## Context

Server rendering and hydration are requirements. React Flow and Svelte Flow support server rendering when the application supplies what the browser would otherwise measure: container `width` and `height`, node `width`/`height` (or `initialWidth`/`initialHeight`) and, for edges, node `handles`.

Angular specifics ([platform research](../research/angular-platform.md)):

- `afterNextRender` and `afterRenderEffect` never run on the server.
- Hydration walks the server DOM and expects the client to create the same structure in the same order. Moving nodes, or creating a view detached and inserting it later, defeats it.
- `ngSkipHydration` is valid only on component hosts and discards the server DOM of that subtree.
- The upstream engine classes (`XYPanZoom`, `XYDrag`, `XYHandle`, `XYResizer`, `XYMinimap`) need a real DOM and pointer events, and cannot run on the server at all. With the kernel of [ADR-0011](0011-angular-native-engine.md) the same pure functions run on both sides.

## Decision

- **Everything in the first paint is a function of signals.** Node positions, edge paths, markers, the viewport transform and the initial `fitView` are computed without the DOM whenever the sizes above are provided.
- **One code path.** The server runs the same kernel functions and the same signals as the browser. What differs is what attaches: the input pipeline and the measurer attach after the first render in the browser, and the clock of the server never ticks ([ADR-0014](0014-input-pipeline-and-gestures.md)). No library code touches a browser global outside a render hook or an explicit platform guard; a lint rule and a server-render test enforce it.
- **The DOM structure is identical on server and client.** Dynamic views are created through view containers in a deterministic order; portals stamp templates in place ([ADR-0005](0005-portals.md)); nothing is moved.
- **Unknown sizes do not cause jumps.** A node without a known size is rendered with `visibility: hidden` and revealed after its first measurement, as upstream does.
- **Ids are deterministic** per flow (marker ids, ARIA ids), so server and client agree and several flows can share a page.
- **`ngSkipHydration` is never used by the library.** The flow hydrates like any other component, and works with incremental hydration and event replay.
- A dedicated fixture application and test suite (WP-301) assert: complete server HTML for a sized graph, zero hydration errors, zero layout shift, no browser global accessed.

## Consequences

- Flows can be part of server-rendered and statically generated pages, including documentation and read-only viewers.
- Every feature needs a "what does this render on the server" answer; it is part of the Definition of Done.
- A flow with no size information renders its nodes hidden on the server. That matches upstream and is documented, with a dev-mode hint.
- Optional renderers (Canvas, WebGL) can only take over after hydration ([ADR-0007](0007-renderer-seam.md)).

## Alternatives considered

- **Client-only rendering behind a platform check.** Simple, and what most Angular diagram libraries do; it fails the requirement and causes layout shift.
- **Skip hydration for the flow subtree.** Server HTML would be thrown away and rebuilt.
- **Estimate sizes on the server.** Guesses produce visible jumps after measurement; explicit sizes are predictable.
