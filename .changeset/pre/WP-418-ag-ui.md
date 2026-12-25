---
'@wireloom/plugins': minor
---

`@wireloom/plugins/ag-ui`: connects a flow to an agent that speaks AG-UI, without a transport and without a dependency. `injectAgUi()` gives the tools, the context and the diagram for the run input, runs the tool calls of the event stream, applies snapshots and JSON Patches as one transaction each, and has the run with its steps, sub-agents and interrupts as signals. What agents may see and do is what `withAgentTools()` says.
