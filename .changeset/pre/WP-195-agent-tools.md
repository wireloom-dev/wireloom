---
'@wireloom/primitives': minor
---

`withAgentTools()` from `@wireloom/primitives/agent-tools` lets an AI agent use a flow. `injectFlowTools()` has the catalogue as a signal, and `call(name, input)`: it checks the input, asks `confirm` before a consequential command, runs the command as one transaction with the origin `agent`, and answers with plain data, never with an error. New commands read and edit the diagram: `graph.describe`, `graph.getNodes`, `graph.getEdges`, `graph.find`, `graph.addNodes`, `graph.addEdges`, `graph.updateNodes`, `graph.updateEdges`, `graph.moveNodes`, `graph.remove`, `graph.patch`, `selection.get` and `viewport.get`. They keep to the flags, extents and guards that hold for a person, and name what they left alone. `expose`, `project` and `prefix` say what an agent may call and see.
