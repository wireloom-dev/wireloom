# ADR-0026: The tool contract, the WebMCP binding and what the adapters require

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-017, confirms and corrects [ADR-0017](0017-agent-tools.md)

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

- The contract is frozen as in section 1: the tool vocabulary in the kernel (`FlowToolResult`, the error codes, `JsonSchema`), `ToolMetadata`, `FlowTool` and `FlowTools` in the primitives. `call` never rejects.
- **Consequential.** The metadata takes `true` or a function of the input. `FlowTool.consequential`, which becomes the hint of a protocol, is `true` only for a literal `true`.
- **Without a `confirm` function a consequential command runs**, and development mode says so once. An application that exposes tools without one has decided that undo is enough. With a `confirm` function, anything but a yes is `rejected`.
- **`graph.patch`** is a built-in command (WP-195). Exposing it grants add, update and remove.
- An edit names what it changed by id, and what it left alone with a reason (`skipped`).
- A write that happens after a wait, for example behind an asynchronous `beforeDelete`, keeps the origin `agent`: the code reads `FlowTransactions.openMeta()` before it waits.
- WebMCP is registered through the browser API directly (section 3), which confirms section 6 of ADR-0017.

## Context

The spike in `spikes/017-agent-interfaces` ran one catalogue through WebMCP in Chromium 158.0.8127.18 and Chrome 159.0.8154.113, through a scripted AG-UI stream and through the A2UI Angular renderer 0.20.0, on Angular 22.3.4.

## Decision

### 1. For WP-001 to freeze

```ts
interface ToolMetadata<I> {
  readonly title?: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly outputSchema?: JsonSchema;
  readonly readOnly?: boolean;
  readonly consequential?: boolean | ((input: I) => boolean);
  readonly untrustedContent?: boolean;
}

// on FlowCommand
readonly tool?: ToolMetadata<I>;

interface FlowTool {
  readonly name: string;      // prefix + command id with '.' written '_'
  readonly command: string;
  readonly title?: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly outputSchema?: JsonSchema;
  readonly readOnly: boolean;
  readonly consequential: boolean; // true only when the metadata says literally `true`
  readonly untrustedContent: boolean;
}

interface FlowTools {
  readonly tools: Signal<readonly FlowTool[]>;
  call(name: string, input: unknown, options?: { readonly signal?: AbortSignal }): Promise<FlowToolResult>;
}

type FlowToolResult =
  | { readonly ok: true; readonly result: unknown }
  | { readonly ok: false; readonly error: { readonly code: FlowToolErrorCode; readonly message: string;
      readonly issues?: readonly { readonly path: string; readonly message: string }[] } };

type FlowToolErrorCode = 'invalid-input' | 'unknown-tool' | 'unavailable' | 'rejected' | 'failed';
```

| Code | When |
|---|---|
| `invalid-input` | The input does not match the schema. `issues` use JSON Pointer paths. Nothing ran |
| `unknown-tool` | The name is not exposed |
| `unavailable` | `canExecute` gave a reason, or the flow was destroyed or the call aborted before the transaction |
| `rejected` | The confirmation said no, a guard vetoed, a flag forbids it, or the input no longer fits the diagram (unknown or duplicate id); `issues` when they are known |
| `failed` | Anything thrown. The message is fixed: internal text does not reach the agent; the error goes to diagnostics |

Changes to ADR-0017:

1. **Tool names have no dots.** WebMCP allows `graph.addNodes`; the Claude API requires `^[a-zA-Z0-9_-]{1,128}$` and rejects it, so the same name over AG-UI would fail. The name is `prefix` + command id with `.` as `_`, at most 64 characters. Command ids keep their dots.
2. **`call` takes an `AbortSignal`.** WebMCP hands one to `execute`, and a call waiting for confirmation must end when it, or the flow, ends.
3. **`consequential` may depend on the input** (`graph.patch` destroys work only when it removes). The protocol hint is then `false`; confirmation still runs.
4. **Availability is asked again after confirmation.** The flow can change while the user decides.
5. **A new built-in command, `graph.patch`** (`add`, `update`, `remove`): one call, one transaction, one confirmation for a mixed change. It is what a shared-state delta becomes. Exposing it grants add, update and remove, whatever else `expose` lists. Without it the shared state is read-only. It cannot remove an optional field.
6. **A read that returns no change commits no transaction.**

### 2. The description and its limits

`describeFlow` is compact text, one entity per line: `id type x,y "label"`, then the edges that start at the listed nodes, `id source>target "label"`. Labels are JSON-quoted, cut at 60 characters, with U+2028, U+2029 and U+0085 escaped, so diagram text cannot start a line. Filters: `type`, `search`, `around`. Paging: `cursor`, `limit`. Default page **20 nodes**, maximum 200, hard cap 16,000 characters.

| Nodes (edges) | JSON of the document | compact, all | default page | page of 200 |
|---|---|---|---|---|
| 10 (10) | 1,309 / ≥443 | 691 / ≥280 | 691 / ≥280 | 691 / ≥280 |
| 100 (118) | 14,149 / ≥4,575 | 6,678 / ≥2,558 | 1,426 / ≥559 | 6,678 / ≥2,558 |
| 1,000 (1,198) | 148,585 / ≥46,695 | 72,539 / ≥26,143 | 1,429 / ≥562 | 14,056 / ≥5,208 |

Characters / tokens. **The token figure is a lower bound** (pre-tokenizer pieces), not a tokenizer's count; see the ICR `WP-017-tokenizer`. Filtered at 1,000 nodes: `search` 1,392 / ≥529, `around` 386 / ≥150.

Compact text is half the size of JSON. Everything at 1,000 nodes is unusable in one result, so paging is not optional. Twenty nodes keep a result within the 1.5K **characters** Chrome suggests per tool output (the unit the research note lacked). `graph.getNodes` refuses a result over 16,000 characters, because `data` has no bound.

**Untrusted content:** `graph.describe` and `graph.getNodes` (and every other read that returns ids, types, labels or `data`) are marked. Edit results are not: they hold only ids and counts. Refusals carry library text, input paths and guard messages written by the application.

### 3. WebMCP: register through the browser API

The binding is direct registration, as ADR-0017 section 6 proposed. Both bindings passed the same tests; the difference is what each can reach and what breaks.

| | Direct | Angular `declareExperimentalWebMcpTool` |
|---|---|---|
| Server rendering and hydration | Registers in `afterNextRender`; nothing on the server; zero console output | Returns on `ngServerMode`; same result |
| Browser without WebMCP | Detects it and reports a diagnostic | Returns silently; the adapter must detect it itself |
| Draft shape (`window.toolManager`) | Supported by the same detection | **Never registers**: looks only for `document.modelContext` and `navigator.modelContext` |
| Flow destroyed while a call waits | Unregisters; our signal ends the call: `unavailable` | Same: Angular aborts the signal it passes to `execute` |
| Two flows, no prefix | The second is rejected per tool (`InvalidStateError: Duplicate tool name`), reported; the first keeps the names, and the second does not take them over | Same |
| Application tool of the same name | Whoever registers second is rejected | Same. `provideExperimentalWebMcpTools` does not await, so in an application the rejection is unhandled (read in the source, not run) |
| Removing one tool while the flow lives | Abort that tool's signal | Only by destroying the injector |
| `exposedTo`, `title`, `outputSchema` | Passed through. The draft calls the first one `exposedToOrigins`. The schema describes the whole answer, `{ ok, result, error }`, because that is what the browser receives | Only `signal` is passed as an option |
| Rename of the Angular function | No effect | `TS2305` and esbuild `No matching export`: the entry point stops building for every consumer |

The browser does not abort the `execute` signal when a tool is unregistered; the call runs on and its result reaches the caller. The binding passes the browser's signal on, and `FlowTools` ends a waiting call when the flow goes. The signal of the registration is not passed on: a delete makes itself unavailable while it runs, and must still answer.

Detection: `document.modelContext ?? navigator.modelContext` with `registerTool`, otherwise `window.toolManager` with `registerTool`. Annotations: for Chrome `readOnlyHint`, `consequentialHint`, `untrustedContentHint`; for the draft `naturalLanguageProperties.annotations` with `effectHint` (`none`, `modifies`, `consequential`) and `outputTrustHint` (`trusted`, `untrusted`), and `outputSchema` is required there. The draft half was tested against a fake only: no browser at hand has it.

Catch the rejection of `registerTool` and report it. Looking for duplicates beforehand, as ADR-0017 says, is not needed (the error does reach the caller) and would race.

The development message in a browser without WebMCP goes to the diagnostics service and only in development mode, so production output stays empty.

### 4. AG-UI (`@wireloom/plugins/ag-ui`)

- Run-input tools are `{ name, description, parameters: inputSchema }` of the catalogue, without `graph_patch`.
- **Shared state** is `{ nodes: { [id]: node without id }, edges: { [id]: edge without id } }`. Keyed by id, because a pointer by array index hits another entity after any removal. Object maps lose order: the adapter must add parents before children (not prototyped).
- A delta is applied to a copy of the **current** projected state, the difference becomes one `graph.patch` call. A delta that no longer applies changes nothing at all, is recorded as `rejected`, and the next run's `RunAgentInput.state` carries the current state.
- The adapter must return `stopPropagation: true` for state events. Otherwise `@ag-ui/client` applies them to its own copy and, on failure, prints the whole state with `console.warn`.
- The adapter must read tool arguments from the message text: the client passes `{}` when they are not JSON.
- Removals by delta or snapshot ask for confirmation, like any other.
- With a `project` option the difference must be merged field by field, so that hidden fields survive (not prototyped).

Peers: `@ag-ui/client` 1.0.7, `@ag-ui/core` 1.0.7, `zod ^3.25.18 || ^4`. The client pins `rxjs` **7.8.1** exactly; beside Angular's 7.8.2 there are two copies and a subclass of `AbstractAgent` does not type check. Applications need an override; the spike has one.

### 5. A2UI (`@wireloom/plugins/a2ui`)

A custom component requires: a class extending `CatalogComponent<Api>` (values arrive in the `props` signal as `BoundProperty`), a **zod 3** object schema built with the common types of `@a2ui/web_core/v1_0`, `createComponentImplementation`, and a catalog with its own id (`BasicCatalogBase` with `extraComponents`). Setup: `provideA2UI` and, for `Text`, `provideMarkdownRenderer(renderMarkdown)`.

- **The packages do not work as published under strict resolution.** `@a2ui/web_core` 0.19.0 depends on `zod ^4.6.6` but its binder reads `_def.typeName`, which only zod 3 has. With zod 4 every binding stays `{"@path": ...}`, silently. The spike overrides `@a2ui/web_core>zod` to 3.25.76. The plugin cannot ship an override for its users: report upstream before WP-419.
- The data keys `child`, `trigger`, `content` and `children` are rewritten into component references wherever they occur in a bound value. The `Flow` node uses `slot` to name its content.
- An action's context is written by the agent. A component sends the clicked node by writing a bound `selected` value and letting the context read it.
- Values are untrusted: the component validates them with the library's validator.
- **Server rendering:** the Angular `Flow` component renders and hydrates. The basic catalog's Web Components do not: the server logs `ReferenceError: document is not defined` (status 200, the client renders them). Catalog content inside a node is missing from the server HTML.

Peers: `@a2ui/angular` 0.20.0 (the research note said 0.19.0), `@a2ui/web_core ^0.19.0`, `@a2ui/markdown-it ^0.2.7`, `@angular/core`, `common`, `platform-browser` `^22.2.3`. `validate-color` is CommonJS and draws a build warning.

## Research facts that turned out different

| [agent-interfaces.md](../research/agent-interfaces.md) says | Observed |
|---|---|
| `chrome://flags/#enable-webmcp-testing` | From the command line `--enable-features=WebMCPTesting` does nothing; `--enable-blink-features=WebMCP` or `--enable-experimental-web-platform-features` works, in Chromium 158 and Chrome 159 |
| Chrome documents `document.modelContext` | Correct; there is no `navigator.modelContext` and no `window.toolManager` in 158 or 159. `'modelContext' in document` is false without the flag |
| `execute` returns a JSON value | `executeTool` takes the listed tool object (not a name) and an input **object**, and resolves to a JSON **string**; `undefined` gives `"undefined"` |
| Draft: description, schemas and annotations in `naturalLanguageProperties` | Also new annotations: `effectHint`, `outputTrustHint`, `audienceHint` instead of the booleans; `outputSchema` required |
| A thrown error reaches the agent as a generic failure | Correct (`OperationError: Tool execution failed.`), and the browser prints the message on the page's console |
| Unit of the 1.5K result budget unknown | Characters |
| Unregistering by aborting the signal | Correct; a running call is not aborted, and in Chrome 159 the list updates asynchronously |
| Angular: behaviour on the server and without WebMCP not documented | Silent return in both |
| `@a2ui/angular` 0.19.0 | 0.20.0, see section 5 |

Confirmed as written: no input validation and no defaults by the browser; duplicate and invalid names reject `registerTool` (1 to 128 characters).

## Consequences

WP-031 takes the validator, `describeFlow` and its limits. WP-195 adds `graph.patch`. WP-196 is one binding file over the browser API with two shapes. WP-418 and WP-419 carry the override problems above into their peer ranges.

## Alternatives considered

- Angular's function as the binding: same behaviour today, but no draft shape, no per-tool removal, and a rename breaks the build.
- State deltas written through a transaction directly: skips validation, exposure and confirmation.
- JSON as the description: twice the size.
