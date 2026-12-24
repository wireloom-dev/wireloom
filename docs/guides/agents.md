# Agents

Let an AI agent read and edit a diagram through tools. A tool is a command that describes itself.

**Without a `confirm` function, deletions go ahead.** Development mode says so once, and undo is then the only safety net. Give `withAgentTools()` a `confirm` function before you expose `graph.remove`.

## Turn it on

`withAgentTools()` makes the catalogue. `withWebMcp()` registers it with the browser, where the browser has WebMCP; on the server and in other browsers it does nothing. WebMCP is a draft standard.

| Option | Meaning |
|---|---|
| `expose` | which commands an agent may call. Without it: every command that describes itself |
| `project` | what of a node or edge an agent may see. Without it: the public fields and `data` |
| `confirm` | asked before a consequential command runs; may return a promise |
| `prefix` | put before every tool name, to tell two flows apart |

::sample agent-editor.ts

## What an agent can do

- Built-in tools read and edit the graph, the selection and the viewport: `graph.describe`, `graph.addNodes`, `graph.addEdges`, `graph.updateNodes`, `graph.moveNodes`, `graph.remove`, `viewport.fitView` and others. The tool name has `_` in place of `.`.
- Its input is checked against the schema before the command sees it. Treat it as untrusted all the same.
- An edit keeps to `draggable`, `deletable`, `connectable`, the extents and the guards, and is one transaction with the origin `agent`.
- A controlled flow emits the changes and applies nothing.

## Try it without an agent

`injectFlowTools()` lists the tools and calls one. A call never throws; it answers with a result, or with an error code such as `invalid-input` or `rejected`. In tests, `provideWebMcpTesting()` from `@wireloom/primitives/webmcp/testing` stands in for the browser.
