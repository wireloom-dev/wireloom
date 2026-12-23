# Investigation: agent interfaces (WebMCP, AG-UI, A2UI)

What was learned about the three protocols through which an AI agent can use a web application, read on **2026-12-23** from the sources listed at the end. Nothing here was run: no browser flag was switched on and no package was installed. The WP-017 spike checks every fact that the design depends on; they are listed in [plan/RISKS.md](../../plan/RISKS.md).

The decision built on this is [ADR-0017](../adr/0017-agent-tools.md).

## Why a diagram library cares

A node editor is one of the hardest things for an agent to use through the screen: meaning is in positions and connections, the interactions are drags, and nothing is a form. The same editor is easy to use through functions: "add these nodes", "connect a to b", "what is selected". All three protocols are ways to offer such functions, or to let an agent show a diagram:

| Protocol | Who is the agent | What the page offers | Fit for this library |
|---|---|---|---|
| **WebMCP** | The browser's own agent, or an extension | Tools registered by the page | Every flow action as a tool. First-class, part of 1.0 |
| **AG-UI** | An agent the application runs or connects to (a copilot) | Tools declared per run, shared state, a stream of run events | The same tools; the diagram as shared state; a run shown on a diagram. An adapter package |
| **A2UI** | An agent that answers with user interface | A catalog of components the agent may place | A flow as a catalog component, so an agent can answer with a diagram. An adapter package |

## WebMCP

A proposed web standard that lets a page register tools for an agent in the browser.

**Status.** A Draft Community Group Report of the W3C Web Machine Learning Community Group, edited by people from Microsoft and Google; not on the standards track. The rendered draft carried the date of the day it was read. Chrome has it behind `chrome://flags/#enable-webmcp-testing` and in an origin trial since Chrome 149. The intent to experiment estimated the trial for Chrome 149 to 156 and a desktop release in 157; that release was not confirmed by anything read. Support in other browsers was not researched.

**The API moves.** From Chrome's change log, versions 147 to 160:

| Chrome | Change |
|---|---|
| 147 | `provideContext()` and `clearContext()` removed |
| 148 | `unregisterTool()` removed; a tool is unregistered by aborting the `signal` passed at registration |
| 149 | `untrustedContentHint` annotation |
| 150, 152 | `navigator.modelContext` deprecated, then removed, in favour of `document.modelContext` |
| 151 | `registerTool()` returns a promise |
| 153 | `execute` receives `{ signal }` as its second argument |
| 154 | `consequentialHint` annotation |
| 156 | `debugging` annotation |
| 159 | optional `outputSchema` |
| 160 | `waitForToolsUntil()`; the `Tool` interface |

The draft specification read on the same day is ahead of what Chrome documents: it puts registration on a `ToolManager` at `window.toolManager`, groups description, schemas and annotations in a `naturalLanguageProperties` member, and keeps `document.modelContext` for discovery (`getTools()`, the `toolchange` event). So even the entry point is not settled.

**What Chrome documents today.**

- `document.modelContext.registerTool(tool, options)`, feature-detected with `'modelContext' in document`. The tool has `name`, `description`, `inputSchema`, optional `outputSchema`, `execute` and `annotations`; the options have `signal` and `exposedTo` (other origins that may see the tool).
- `execute(input, { signal })` returns any JSON-serialisable value, possibly as a promise.
- Annotations: `readOnlyHint`, `untrustedContentHint` (the result contains data the site does not control), `consequentialHint` (irreversible or high-stakes; an agent is expected to ask the user), `debugging`.
- Names (draft): 1 to 128 characters from ASCII letters, digits, `_`, `-` and `.`; a duplicate name rejects the registration. Chrome's guidance suggests budgets, not limits: 30 characters for a name, 500 for a tool description, 150 for a parameter description, and about 1.5K for a result (the unit of the last figure was not recorded when the page was read; WP-017 checks it).
- **The browser does not validate the input against `inputSchema` and does not apply `default`.** The page must.
- **A thrown error reaches the agent only as a generic failure.** Chrome's guidance is to return the error as a value.
- There is no shipped way to ask the user for confirmation from inside a tool. A `requestUserInteraction` method is discussed, not specified. `consequentialHint` is a hint to the agent, not an enforcement; the page keeps its own confirmation.
- A page can list and call tools itself, with `getTools()` and `executeTool(tool, input, { signal })`, which is what tests use. There are `toolchange`, `toolactivated` and `toolcancel` events, and DevTools has a WebMCP pane.
- Secure contexts only. A permissions policy `tools`, default `self`; a cross-origin frame needs `allow="tools"`.
- A declarative variant annotates HTML forms (`toolname`, `tooldescription`, `toolparamdescription`). It is an explainer, not part of the draft, and it is about forms, so it does not apply to a canvas.

**Security guidance.** Indirect prompt injection is named as the main risk: text the site does not control (user content, external data) ends up in a tool result and steers the agent. Mark such results with `untrustedContentHint`, mark irreversible actions with `consequentialHint`, expose tools only to origins that need them, and do not ask for more input than the action needs.

### Angular's own WebMCP support

Angular 22 has experimental support in `@angular/core`:

- `provideExperimentalWebMcpTools(tools)` returns environment providers for the application or a route; the tools are registered when the environment is initialised and unregistered when its injector is destroyed.
- `declareExperimentalWebMcpTool(tool, injector?)` registers one tool from any injection context and unregisters it when that context is destroyed.
- `execute` runs in the injection context of that injector, so it may call `inject()`.
- Tool names must be unique: a duplicate throws.
- Neither inputs nor outputs are validated against the schemas.
- `@angular/forms/signals` has `provideExperimentalWebMcpForms()`, which turns a signal form into a tool.
- For tests the guide suggests a third-party mock of the browser API and names no testing helper of its own.
- The guide warns that the API may change outside major versions. What happens on the server and in a browser without WebMCP is not documented.

The documentation of the next minor (22.4) showed the same names.

## AG-UI

An event protocol between an agent and the application in front of the user, created by CopilotKit and developed in the open (MIT).

**Status.** Version 1.0, described as a stable, frozen specification backed by a JSON Schema, with the TypeScript packages `@ag-ui/core`, `@ag-ui/client`, `@ag-ui/encoder` and `@ag-ui/proto`. No Angular client is named by the AG-UI documentation itself; CopilotKit lists Angular among its clients.

**Shape.**

- One message goes from the application to the agent: `RunAgentInput`, with `messages`, `tools`, `state`, `context`, `forwardedProps` and `resume`. Everything else is a stream of events from the agent.
- **Tools.** The application declares `{ name, description, parameters }` with a JSON Schema in `RunAgentInput.tools`. A call arrives as `TOOL_CALL_START`, any number of `TOOL_CALL_ARGS` text deltas and `TOOL_CALL_END`; the application must not act before the end. The run then finishes, and the application answers in the next run with a message of role `tool` for each call.
- **State.** `STATE_SNAPSHOT` replaces the shared state; `STATE_DELTA` is an RFC 6902 JSON Patch applied atomically. The application sends its current state only at the start of a run, in `RunAgentInput.state`.
- **Context.** `RunAgentInput.context` is a list of `{ description, value }` strings the agent puts in front of the model.
- **Runs.** `RUN_STARTED`, `RUN_FINISHED`, `RUN_ERROR`, `STEP_STARTED` and `STEP_FINISHED` with a `stepName`, events for sub-agents, text, reasoning and activity.
- **Interrupts.** A run can finish with an interrupt that the next run resumes: the protocol's form of "wait for the user".
- **Transport.** HTTP with server-sent events is the required binding; others are allowed.
- AG-UI is not a generative user interface format. It carries such formats, and names A2UI among them.

**Why it matters here.** The three things an application built on AG-UI shares with its agent are exactly what this library's runtime already has as values: a list of callable actions (commands), a document (nodes, edges, viewport) and a stream of changes (committed transactions). And node diagrams are the usual way to show what an agent is doing, which is what the step events describe.

## A2UI

A declarative format in which an agent describes user interface that the client renders with its own components. Developed in the open in the `a2ui-project/a2ui` repository (Apache 2.0).

**Status.** Specification 1.0, marked current, created in June 2026 and last updated on 2026-12-15. The Angular renderer is `@a2ui/angular`, version 0.19.0, with `@angular/core ^22.2.3` as a peer.

**Shape.**

- The agent sends `createSurface`, `updateComponents`, `updateDataModel`, `deleteSurface`, `callRendererFunction` and `agentFunctionResponse`. Components are a flat list; each has an id and a type name from a **catalog**, and refers to its children by id.
- A property is a literal or a binding to the data model, `{ "@path": "/flights/0/summary" }`.
- A **catalog** is the contract between agent and renderer: the components, their properties as JSON Schema, and functions. A client advertises the catalogs it supports. Applications can add **custom catalogs with their own components**.
- User actions go back as an `action` message with a name, the source component and a context of resolved values; the client can also send its whole data model.
- The Angular renderer is set up with `provideA2UI({ catalogs })` and renders `<a2ui-surface>`. A custom component is an Angular component that extends the renderer's catalog component base class and reads its properties from a signal; it is paired with a schema and added to a catalog.
- Transports named by the specification: AG-UI, A2A and MCP.

**Security model.** The agent can only place components the application registered, and no code from the agent runs on the client. The renderer's documentation still treats everything the agent sends as untrusted data.

**Why it matters here.** "Answer with a diagram" is a natural thing for an agent to do: a plan, a dependency graph, a workflow. A flow in a catalog lets it do that with real, interactive nodes instead of an image, and the children mechanism lets the content of a node be other catalog components.

## What the three have in common

| | WebMCP | AG-UI | A2UI |
|---|---|---|---|
| A named action with a JSON Schema for its input | a tool | a tool | a catalog function, an action |
| Who validates the input | the page: the browser does not | the application | the renderer checks the catalog; values are untrusted |
| Results and errors are JSON values | yes | yes, a `tool` message | yes |
| A notion of "ask the user first" | `consequentialHint`, by the agent | interrupts | actions that need a user gesture |
| A notion of untrusted content | `untrustedContentHint` | not in the protocol | the whole model |

So one catalogue of self-describing, validated commands serves all three, and each protocol needs only a thin adapter. That is the design of [ADR-0017](../adr/0017-agent-tools.md).

## Sources

Read on 2026-12-23. The pages are documentation and drafts that change; the dates are the "last updated" dates the pages showed.

- WebMCP draft: `https://webmachinelearning.github.io/webmcp/` and its source and explainers in `https://github.com/webmachinelearning/webmcp`
- Chrome: `https://developer.chrome.com/docs/ai/webmcp` (2026-10-07), `/imperative-api` (2026-11-26), `/declarative-api` (2026-09-25), `/secure-tools` (2026-09-01), `/updates` (2026-12-14), and the guide `https://developer.chrome.com/docs/modern-web-guidance/guides/webmcp/agentic-javascript-tools`
- Angular: `https://angular.dev/ai/webmcp` and the API pages `provideExperimentalWebMcpTools`, `declareExperimentalWebMcpTool`, `WebMcpToolDescriptor`, `WebMcpClient` under `https://angular.dev/api/core/`, and `provideExperimentalWebMcpForms` under `/api/forms/signals/`
- AG-UI: `https://docs.ag-ui.com` (specification 1.0: run input, events, tool calls, state, interrupts, transports) and `https://github.com/ag-ui-protocol/ag-ui`
- A2UI: `https://a2ui.org` (specification 1.0, catalogs, data binding, actions, SDKs) and the Angular renderer in `https://github.com/a2ui-project/a2ui`
