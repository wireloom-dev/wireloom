---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Agent tools are an entry point of their own: `withAgentTools()`, `injectFlowTools()` and their types come from
`@wireloom/primitives/agent-tools`. A command has a `title`, which `<wl-control-button>` shows, and `commands.list()`
has the `tool` of a built-in command only with `withAgentTools()`.
