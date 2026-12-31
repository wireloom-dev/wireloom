# ADR-0038: An agent gets what a developer has, when the application says so

Status: Accepted (owner) · Date: 2026-12-30 · Concerns: [ADR-0011](0011-angular-native-engine.md), [ADR-0017](0017-agent-tools.md), [ADR-0036](0036-agents-and-looks.md), [ADR-0037](0037-agents-and-the-canvas.md)

## Context

ADR-0036 and ADR-0037 let an agent decide how a diagram looks and set up its canvas, and leave out what is not harmless: addresses, class names, HTML attributes, what a person may do with an element, functions, the options for keyboards and screen readers, and the renderer of the edges. The owner wants an agent to get every access a developer gets.

What an agent writes may still come from somebody else's text. Whether that matters depends on what the application lets the agent read, and only the application knows it.

## Decision

1. `withAgentTools({ access: 'full' })` opens the rest. The default stays `'safe'`, which is what ADR-0036 and ADR-0037 describe.
2. One option for all of it. An application decides whether it trusts what the agent reads, and not property by property.
3. Full access is no access to code; that is a decision of its own ([ADR-0039](0039-agent-code.md)). Handlers such as `onclick`, `javascript:` addresses and attributes with HTML are refused. The application registers functions by name in `functions`, and an agent chooses one. That works without full access, since registering a function is the permission.
4. `confirm`, `expose` and the guards of the application count as before. A change that lets a person do more, and every choice of a function, is consequential. An agent cannot take a guard away.
5. The renderer of the edges can be changed while a flow runs. An `EdgeLayer` may offer `choiceOf(edges)`: the names it can draw with, and a signal with the one in use. The canvas layer offers `svg` and `canvas`, the WebGL layer all three. `injectEdgeRenderer()` is the same for a developer.
6. A tool describes what it takes. The schemas follow `access`, so a model is not told about what would be refused.
7. A2UI is configured apart from the flow, so `flowCatalog()` has an `access` of its own.

## Consequences

- With full access a text the agent reads can make the browser load an address that carries what is in the diagram. The guide says so first, and names the content security policy as the limit.
- `choiceOf` is optional: an `EdgeLayer` of an application keeps working and offers no choice.
- A flow that is SVG now has an empty canvas in the page once it was drawn on one, and always with the WebGL layer. Nothing is drawn on it, and it takes nothing of the graphics card.
- What is read once or says how the application works stays out: `id`, `controlled`, `debug`, `width`, `height`, `defaultViewport`, `fitView`.
- A new field of a node, an edge or the flow is out of reach until it is added to the schemas.

## Alternatives considered

- Full access by default: the first page with a hidden instruction would read out a diagram.
- An option for each group, such as addresses or class names: many combinations to test, and nobody can tell which are safe together.
- Functions as text, compiled in the page: whoever writes a text the agent reads would run code as the user.
