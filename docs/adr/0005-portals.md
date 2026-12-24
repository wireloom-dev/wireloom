# ADR-0005: Portals as a template registry

Status: Accepted, confirmed by [ADR-0020](0020-portal-registry.md) (WP-011) · Date: 2026-12-05

## Context

Edge labels are HTML declared inside an SVG edge but must render in an HTML layer above the edges. Node and edge toolbars render outside their element so they are not scaled or clipped. The viewport portal lets applications add content to the transformed viewport. React uses `createPortal`; Svelte moves the DOM node with `appendChild`.

Angular hydration requires the client to create the same DOM structure as the server and forbids moving nodes. Angular's own hydration tests show that a `TemplateRef` passed to and stamped by another component hydrates, as long as the declaring component is hydrated ([platform research](../research/angular-platform.md)).

## Decision

- A flow-scoped `PortalRegistry` holds `TemplateRef`s by target: `viewport-back`, `viewport-front`, `edge-labels`, `root`.
- A structural directive (`*wlPortal`, and the components built on it) registers its template instead of rendering it in place.
- An outlet component in each target layer stamps registered templates with `ngTemplateOutlet`, passing the declaring injector so node and edge context remain injectable.
- No DOM node is created or moved outside Angular's renderer. CDK's `DomPortalOutlet` is not used.

## Consequences

- Portals work with server rendering, hydration, incremental hydration and event replay.
- Portal content keeps the dependency injection context of where it was written.
- Ordering inside a target is registration order. [ADR-0020](0020-portal-registry.md) has the rule that keeps it identical on server and client.
- One extra indirection for a feature that looks trivial in React.

## Alternatives considered

- **Move DOM nodes** (the Svelte approach). Breaks hydration.
- **Render labels inside the SVG with `foreignObject`.** Scaling and browser inconsistencies; unlike upstream.
- **Skip hydration for flows.** Throws away the server-rendering goal.
