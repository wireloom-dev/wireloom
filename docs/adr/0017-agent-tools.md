# ADR-0017: Agents are first-class users: one tool catalogue, a thin adapter per protocol

Status: Accepted; the contract and the WebMCP binding were confirmed by [ADR-0026](0026-agent-tool-contract.md) (WP-017), and D13 stood on its default · Date: 2026-12-23

The requirement is the owner's (2026-12-23); the design below is the answer to it.

## Context

The owner asked for first-class WebMCP support, and for AG-UI and A2UI where they are relevant. What the three protocols are, and how unsettled some of them still are, is in [agent-interfaces.md](../research/agent-interfaces.md). The facts that shape the decision:

- A node editor is hard for an agent to use through the screen and easy to use through functions. Every one of the protocols offers functions with a name, a description and a JSON Schema for the input.
- This library already has one door for every action: **commands** on **one write path** ([ADR-0015](0015-commands-transactions-interceptors.md)). A key, a button and a test run the same command; guards may veto it, interceptors may rewrite it, and what happens is one transaction with an inverse.
- Neither the browser nor Angular validates what an agent sends against the declared schema, and none applies defaults. A thrown error reaches the agent as "it failed", without the reason.
- Text in a diagram is user content. Returned to an agent, a node label can carry instructions: indirect prompt injection, the main risk the WebMCP guidance names.
- WebMCP is a draft. Its entry point and its way to unregister a tool changed within a few Chrome versions, and the draft specification already differs from what Chrome documents. Angular 22 has its own experimental WebMCP functions in `@angular/core`, which may change outside major versions.
- AG-UI 1.0 is frozen. A2UI's specification is 1.0, its Angular renderer is not.

## Decision

**An agent is a user of the library, like a person with a mouse and a person with a keyboard.** It gets the same door, the same rules and the same undo. The library does not grow a second API for agents.

```mermaid
flowchart LR
  W["WebMCP<br/>the browser's agent"] --> T
  G["AG-UI<br/>the application's agent"] --> T
  U["A2UI<br/>agent-made interface"] --> T
  X["tests · scripts"] --> T
  T["FlowTools<br/>catalogue · validate · confirm · project"] --> C["commands"]
  C --> P["one write path<br/>guards · interceptors · transaction with origin agent"]
  P --> S["entity signals"]
  S --> R["result as plain data"] --> T
```

### 1. A command describes itself

A command may carry **tool metadata**: a description written for a model, a JSON Schema for its input, optionally one for its result, and three statements about itself:

| Statement | Meaning | Becomes |
|---|---|---|
| `readOnly` | It changes nothing. | WebMCP `readOnlyHint` |
| `consequential` | It cannot be taken back by the user in one step, or it destroys work. | WebMCP `consequentialHint`; the confirmation policy below |
| `untrustedContent` | Its result contains text the application does not control. | WebMCP `untrustedContentHint` |

A command without tool metadata is never offered to an agent. A command that only moves the keyboard focus, such as `edgePoint.focus` and `canvas-edges.focus`, has none on purpose: where the focus is belongs to the person at the page, and to an agent it is of no use. It is the only kind of command of the library without. Every built-in command has it once agent tools are on: its texts are part of `withAgentTools()`, so an application without agents does not load them, and `commands.list()` shows them only then. Plugin and application commands get it the same way, so `history.undo` or an application's `tasks.complete` is a tool as soon as its author describes it.

> Extended by [ADR-0036](0036-agents-and-looks.md): `graph.getTypes`, and an agent may set how nodes and edges look.

The built-in commands so far are about the viewport and the selection. Agents also need to read and edit the graph, so the runtime adds commands that mirror the flow instance: `graph.describe`, `graph.getNodes`, `graph.getEdges`, `graph.find`, `graph.addNodes`, `graph.addEdges`, `graph.updateNodes`, `graph.updateEdges`, `graph.moveNodes`, `graph.remove`, `graph.patch`, `selection.get`, `selection.set` and `viewport.get`. They are ordinary commands: a context menu or a test may run them too.

### 2. `FlowTools` is the only way in for an agent

A runtime contract with two members: the catalogue of tools that are exposed right now, as a signal, and `call(name, input, { signal })`, which returns a promise of a result value. A call does five things in this order, for every protocol:

1. **Validate.** The input is checked against the schema by the kernel's validator, defaults are applied and unknown properties are refused. Nothing reaches a command unvalidated.
2. **Check availability.** `canExecute` is asked. A command that cannot run now answers with the reason.
3. **Confirm.** A consequential command waits for the application's `confirm` function when one is configured. No protocol can skip it. Availability is asked again afterwards, because the flow may have changed.
4. **Run as one transaction** with the origin `agent` and the tool name as its label. Guards and interceptors run as for any other origin, and can tell that an agent is asking. The state mode decides who applies, as always. One call is one step for undo.
5. **Answer with plain data.** A result, `{ ok: true, result }`, that names what changed by id, or a refusal, `{ ok: false, error: { code, message, issues } }`, with the codes `invalid-input`, `unknown-tool`, `unavailable`, `rejected` and `failed`. Errors are values, because a thrown error tells an agent nothing.

### 3. Nothing is exposed until the application says so

`withAgentTools()` switches the catalogue on for a flow, and its options narrow it:

- `expose`: which commands. Without it, every command that has tool metadata.
- `project`: what of a node or an edge an agent may see. Without it, the fields of the public data model and `data` as it is. An application with private data in `data` writes a projection.
- `confirm`: the function asked before a consequential command runs.
- `prefix`: put before every tool name, for pages with several flows. The name of a tool is the prefix and the command id with `_` for `.`, such as `graph_addNodes`.

Without `withAgentTools()` a flow has no catalogue, and no adapter has anything to register. The feature is an entry point of its own, `@wireloom/primitives/agent-tools`.

### 4. The pure half is in the kernel

`@wireloom/kernel` gets a directory `tools`: the JSON Schemas of the data model as plain objects, a validator for the subset of JSON Schema those schemas use (with limits on depth and size), and `describeFlow`, which turns a flow document into a compact, bounded, deterministic description with filters and paging. No Angular, no DOM, so the same code can serve an agent from a server or a worker.

### 5. A thin adapter per protocol

| Adapter | Where | When | What it does |
|---|---|---|---|
| **WebMCP** | `@wireloom/primitives/webmcp`, `withWebMcp()` | 1.0 | Registers every exposed tool with the browser while the flow exists, forwards calls to `FlowTools`, maps the three statements to annotations. Nothing on the server; nothing, and one development message, in a browser without WebMCP |
| **AG-UI** | `@wireloom/plugins/ag-ui` | beyond parity | The tools for the run input; a tool call from the event stream to `FlowTools` and back as a tool message; the diagram as shared state, with snapshots and JSON Patch deltas applied as transactions; run and step events as signals, to show a running agent on a diagram |
| **A2UI** | `@wireloom/plugins/a2ui` | beyond parity | A catalog with a `Flow` component for the Angular renderer, so an agent can answer with an interactive diagram whose nodes may hold other catalog components; user actions on it go back to the agent |

An adapter contains no flow logic and no validation of its own. It translates names and shapes, and owns the lifecycle its protocol needs.

### 6. The WebMCP binding is one file

Two ways to register a tool exist: the browser API, and Angular's `declareExperimentalWebMcpTool`. Angular's way fits best: tools are bound to an injector and `execute` runs in its injection context. But it is experimental, and a library entry point that imports a symbol Angular renames in a patch release stops compiling for everybody.

- The adapter talks to registration through **one internal binding** with two operations: register a tool until a signal aborts, and report whether WebMCP is there.
- **Until Angular's functions are stable**, the binding uses the browser API directly, found by feature detection (`document.modelContext`, and what the draft moves to), and runs `execute` in the flow's injection context itself. The WP-017 spike confirmed this choice.
- **Once they are stable** in the supported Angular range, the binding switches to them. Nothing outside that file changes, and no story changes.
- Either way the tools of a flow live beside the tools an application declares through Angular and beside its signal-form tools. A duplicate name makes the browser reject the registration; the adapter reports it through diagnostics, with both owners where it knows them.

### 7. Safety is part of the model, not of an adapter

- Read commands whose result contains labels or `data` are marked `untrustedContent`. `graph.remove` is `consequential`, and `graph.patch` is when it removes something. Whatever else lets an agent change the diagram, such as the shared state of AG-UI, goes by the rules of `graph.patch`: it needs that tool to be exposed, and it asks `confirm` with the input the tool would have had, everything that goes included. The answer holds for exactly that change.
- An agent sees only the projection. It never receives a DOM element, a function or a signal.
- An agent gets no more than the application allows. `expose` decides which commands exist for it at all. Its edits respect what the application switched off for people: the flags `draggable`, `connectable`, `deletable` and `selectable`, the extents, the guards and the state mode. It cannot switch `withAgentTools()` on, change its own exposure or answer its own confirmation. An application that wants an agent to do more than a person writes a command for it.
- Every transaction of an agent is tagged, so an application can log, review, restrict or undo agent edits as a group.
- Results are bounded: lists are paged and a description has a size limit.

## Consequences

- One description of an action serves the keyboard, the toolbar, tests and three agent protocols. A new protocol is a new adapter, not a new feature in every part of the library.
- Agent edits are undoable, reviewable and synchronised like any other edit, with no extra code in the history or collaboration plugins.
- The contract freeze (WP-001) grows by the tool metadata on `FlowCommand`, the `FlowTools` contract and the origin `agent`.
- A schema validator is written and owned here, limited to the keywords the library's own schemas use. A command may bring its own validator for anything beyond that.
- The WebMCP adapter will need maintenance while the standard moves. It is a secondary entry point so that a break there cannot break the rest, and its binding is one file.
- AG-UI and A2UI bring third-party packages. They are optional peers of their plugin packages only; the three libraries stay free of dependencies.
- Describing every built-in command for a model is real writing work, and the descriptions are public API: they are covered by the API goldens.

## Alternatives considered

- **A WebMCP plugin with its own handlers** for add, connect and delete. Quick, but it would be a second door: its own validation, no guards unless re-implemented, no undo, and the same again for AG-UI.
- **Expose the flow instance methods directly as tools.** They take live objects and functions, have no descriptions, and bypass availability and confirmation.
- **Let an agent use the canvas through the screen**, helped by better ARIA. Accessibility is a requirement of its own (WP-150), but dragging by coordinates is slow and unreliable for an agent, and it cannot be validated or confirmed per action.
- **On by default.** An application's diagram data would become readable by any agent in the browser without the developer having decided it.
- **Import Angular's experimental WebMCP functions from the start.** The most idiomatic today, at the price of a build that can break in a patch release of Angular.
- **Put AG-UI and A2UI into 1.0.** They need third-party packages and are useful only to applications that already use those protocols; they are optional packages that can be released on their own schedule. Decision D13 can move them forward.
