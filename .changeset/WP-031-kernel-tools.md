---
'@wireloom/kernel': minor
---

The pure half of agent support: `modelSchemas`, the data model as JSON Schema with descriptions for a model; `validateInput`, which checks untrusted input against a schema within fixed limits and applies defaults; `validateSchema`, which refuses a schema with a rule the validator would not check; `describeFlow`, a compact description of a flow with filters, pages and a size limit; `projectNode` and `projectEdge`, which apply the projection of an application; and `pickProperties`, `makeOptional`, `arrayOf`, `toolResult` and `toolRefusal` for authors of tools.
