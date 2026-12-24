---
'@wireloom/primitives': minor
---

`withWebMcp()` from `@wireloom/primitives/webmcp` registers the tools of `withAgentTools()` with the browser, for the agent of the browser. A tool is registered after the first render, while its command can run and while the flow is there. Only the origin of the page sees the tools; `exposedTo` names others. It does nothing on the server and in a browser without WebMCP, which development mode says once. A name that something else on the page has is reported to `(flowError)`; give each flow a `prefix`. WebMCP is a draft: this version knows `document.modelContext`, as Chromium 158 and 159 have it behind a flag, and `window.toolManager` of the draft of 2026-12-24.

`provideWebMcpTesting()` and `WebMcpTestingController` from `@wireloom/primitives/webmcp/testing` list the registered tools in a unit test and call one as an agent would, without a browser flag.
