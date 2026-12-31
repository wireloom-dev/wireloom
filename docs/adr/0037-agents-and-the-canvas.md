# ADR-0037: An agent sets up the canvas like the author of the template

Status: Accepted (owner) · Date: 2026-12-30 · Concerns: [ADR-0017](0017-agent-tools.md), [ADR-0036](0036-agents-and-looks.md)

## Context

With ADR-0036 an agent decides how nodes and edges look. It could not touch what is around them: the background, the minimap, the controls, light or dark, and the options of `<wire-loom>`. The owner wants an agent to have the control a programmer has who wires a flow.

These are inputs in a template of the application. An agent cannot write the template, and the background, the minimap and the controls are entry points of their own, which an application that does not use them must not load.

## Decision

1. `withAgentSettings()` in `@wireloom/core/agent-settings` adds the commands `flow.getSettings` and `flow.setSettings`. It is separate from `withAgentTools()` because it brings the three components with it.
2. What is set lies above the inputs. Options are one more source of `FlowOptions`. The background, the minimap and the controls read their inputs through the token `PART_INPUTS`; nobody provides it by default, and then they read their own.
3. A part the application does not have is added in the `root` layer of the flow, in the browser and after the first render, so hydration sees what the server has rendered.
4. A change is checked as a whole and done as a whole. Colours and styles follow ADR-0036.
5. What allows the user more than before is consequential, so `confirm` is asked: dragging, connecting, selecting, reconnecting, the connection mode, the extents and the keys.
6. Settings are no part of the document, so undo does not cover them. They are plain data: `injectAgentSettings()` hands them to the application to save, and `reset` takes them back.
7. Without full access ([ADR-0038](0038-full-access.md)) an agent does not set functions, class names, what is read once, `nodeOrigin`, or what serves keyboards and screen readers. Of `defaultEdgeOptions` it sets what it may set of one edge, and the other fields of the application stay.

## Consequences

- An application that does not use the feature gets nothing but one optional injection in each of the three components.
- `defaultEdgeOptions` and `connectionLineStyle` are joined with the value the application has at the time of the change. When the application changes its own value later, the agent's stays until the next change or a reset.
- A new input of the flow or of one of the three components is out of reach for an agent until it is added to the schemas of the entry point.
- The renderer of edges (SVG, canvas, WebGL) is a setting only with full access ([ADR-0038](0038-full-access.md)).

## Alternatives considered

- Asking each application to bind its inputs to signals and to write a command: what was possible before, and the work nobody wants to do.
- In `withAgentTools()`: every application with an agent would load the minimap.
- Settings in the document, with undo: a user who takes back a node would also turn the light on.
