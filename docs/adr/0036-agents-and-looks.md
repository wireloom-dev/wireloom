# ADR-0036: An agent decides how a diagram looks, within a list of harmless properties

Status: Accepted (owner) · Date: 2026-12-29 · Concerns: [ADR-0017](0017-agent-tools.md), [ADR-0026](0026-agent-tool-contract.md)

## Context

The first tools let an agent set the type, the data, the size and the label of an element. Styles and arrow heads were left out as "not its business". The owner has decided otherwise: an agent should have full control over how a diagram looks. Two things stood in the way: an edit with a style was refused, and an unknown type was accepted and drew the default node, so an agent could not find out what it had to work with.

What an agent writes may come from a text somebody else has written. A style is not harmless by itself: `url()` sends a request to an address of the writer's choice, with whatever the agent puts into it, and `position` or `transform` puts a node over a button of the application.

## Decision

1. An agent may set `style` of a node, and `style`, `labelStyle`, `labelShowBg`, `labelBgStyle`, `labelBgPadding`, `labelBgBorderRadius`, `pathOptions`, `markerStart` and `markerEnd` of an edge.
2. The properties of a style are a fixed list in the kernel: colours, borders, shadows, fonts, padding, opacity, stroke and fill, and the variables `--xy-*` and `--wl-*`. A value holds letters, digits, a few signs and functions from a list. Everything else is refused with its path; a list of what is forbidden would miss the next feature of CSS.
3. A style is changed property by property, and `null` takes one away, so an agent does not wipe out what it was not shown. Only calls of agents work like this; the application replaces a style whole, as before, and may set anything.
4. `graph.getTypes` lists the types that something draws. The kit tells the runtime through the contract `ElementTypes`. An unknown type is refused. The application describes its own types with the option `types`, and `data` is checked against the schema it gives.
5. AG-UI has the same rules, applied to what the agent has changed. In A2UI a wrong part of a look is left out and reported, and the element is drawn: an answer with a wrong colour is better than none.
6. Class names and HTML attributes stay with the application.

## Consequences

- The texts and schemas of the catalogue are about a third longer. The list of properties is written once per schema of a node and not for edges.
- An application that shows styles only it should choose leaves the editing tools out of `expose`.
- A new harmless property of CSS has to be added to the list.
- Icons are content, so they come from a node type and its `data`, or from an emoji in the label.

## Alternatives considered

- Any CSS: one sentence in a document the agent reads could send its contents away.
- A few named looks instead of CSS ("danger", "muted"): safe, and not the control that was asked for. An application can offer them as node types.
- Drawing the default node for an unknown type, as xyflow does for the application: the agent is told that it worked, and it did not.

## Since then

[ADR-0038](0038-full-access.md) lets an application lift these limits for an agent it trusts. They stay the default.
