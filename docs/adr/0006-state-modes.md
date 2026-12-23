# ADR-0006: Explicit state modes, changesets before apply

Status: Accepted · Date: 2026-12-05

## Context

xyflow has a controlled mode (the application applies changes) and an uncontrolled mode (the library does). React infers the mode from which props are passed; Svelte and Vue write back through `bind:` and `v-model`.

Angular's `model()` gives two-way binding, but ([platform research](../research/angular-platform.md)):

- when the parent binds one-way, a `set()` inside the component changes only its local value and the parent is not told;
- there is no API to ask whether an output or model has a listener.

So the library cannot infer "controlled" from the template.

## Decision

`nodes`, `edges` and `viewport` are `model()` inputs with four explicit modes:

| Usage | Mode |
|---|---|
| `[(nodes)]` | Two-way: the flow applies changes and writes back |
| `[nodes]` | One-way: flow-local state, replaced when the parent passes a new reference |
| `[defaultNodes]` | Uncontrolled: initial value only |
| `[nodes]` with `controlled` | Controlled: the flow only emits |

In every mode the flow first emits `(nodeChanges)` / `(edgeChanges)` with a `NodeChangeset` / `EdgeChangeset` built by the transaction ([ADR-0015](0015-commands-transactions-interceptors.md)). Subscribers may inspect, rewrite or empty it. Then, unless `controlled`, the flow applies it.

In the non-controlled modes a completed connection is added as an edge automatically (Svelte semantics), after `[beforeConnect]`. In controlled mode `(connect)` is emitted and nothing else happens (React semantics).

## Consequences

- The common case is one line (`[(nodes)]`) with no handlers.
- Integration with external state (NgRx, services) is a first-class, explicit mode.
- Interception works in every mode, which is what undo, validation and collaboration plugins need.
- Two similarly named outputs exist: `(nodesChange)` from the model (the new array) and `(nodeChanges)` (the changeset). Documentation must be clear about it.

## Alternatives considered

- **Infer controlled mode from a listener.** Not possible in Angular.
- **Only two-way binding.** No clean integration with unidirectional state management.
- **Emit plain change arrays as React Flow 12 did.** Upstream 13 moved to changesets and stopped exporting `applyNodeChanges`.
