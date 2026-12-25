# WP-031: names of the kernel tools directory for the glossary

Status: done
Requested by: agent-031 on 2026-12-23
Blocks: nothing, nice to have

## Need
The brief describes functions the glossary does not name: the check of a schema at registration, the helpers for tool authors and the projection. They are public, so they need names there.

## Smallest change that would work
In `docs/architecture/glossary.md`, section Agents, after the row of `validateInput`:

- `modelSchemas`: the data model as JSON Schema, by type name: `modelSchemas.Node`.
- `validateSchema(schema)`: what is wrong with the schema of a tool; empty when the validator supports it. Called when a command is registered.
- `InputLimits`, `defaultInputLimits`: how much work an input may cause.
- `FlowProjection`, `projectNode(node, projection)`, `projectEdge(edge, projection)`: the projection in the kernel, and an element as an agent sees it. `AgentProjection` of the primitives is assignable to it.
- `pickProperties`, `makeOptional`, `arrayOf`: build the input schema of a command from the model schemas.
- `toolResult(result)`, `toolRefusal(code, message, issues)`: the two answers of a call.

## Alternatives considered
Keep them out of the public API: WP-195 and the authors of plugins need them.

## Meanwhile
Everything is implemented with these names. Nothing waits.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
