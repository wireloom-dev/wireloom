# ADR-0015: One write path: commands, transactions, interceptors and guards

Status: Accepted; the types were frozen by WP-001 · Date: 2026-12-23

## Context

In xyflow a state change can start in many places (an engine callback, a hook, an instance method, a key handler in the framework layer) and reaches the application as arrays of change objects through `onNodesChange` and `onEdgesChange`, or is applied internally when the flow is uncontrolled. Around that grew: a queue that batches `setNodes` calls in React, experimental "middlewares" that may rewrite changes, `onBefore*` callbacks that may veto some actions, and a `dragging` flag on position changes as the only hint that several changes belong to one user action. Undo, collaboration and audit features have to reconstruct intent from that stream.

Angular has established shapes for all of these needs: functional interceptors (`HttpInterceptorFn`), functional guards (`CanActivateFn`) that run in an injection context, and providers that compose with `withXxx()` features.

## Decision

**Transactions are the only way state changes.** Every mutation, whether it comes from a gesture, a key, an instance method or a plugin, is a transaction handled by `FlowTransactions`:

```mermaid
flowchart LR
  S["source<br/>gesture · command · API · plugin"] --> T["transaction<br/>changes + meta"]
  T --> G["guards<br/>may veto or reduce"]
  G --> I["interceptors<br/>may rewrite"]
  I --> E["(nodeChanges) / (edgeChanges)<br/>mutable changeset"]
  E --> A["apply to entity sources<br/>by state mode"]
  A --> X["indexes · derived events"]
  X --> C["committed transaction<br/>changes, inverse, meta"]
```

- A transaction carries **changes** (the xyflow change types: add, remove, replace, position, dimensions, select) and **meta**: an origin (`user`, `api`, `remote`, `history`, `agent`, `derived`), a label, the gesture that produced it, and whether it is still **live**.
- A drag, a resize or a marquee is one **live transaction**: it emits changes while it runs and commits once. One user action is one unit for undo, collaboration and audit, with no reconstruction.
- A bare instance call (`updateNode`, `setNodes`, `addEdges`) is its own transaction and commits synchronously, so the next line reads what the previous line wrote. `flow.transact(fn, meta)` groups several calls into one.
- The order of the elements is part of a transaction (`nodeOrder`, `edgeOrder`), not of a changeset ([ADR-0021](0021-entity-store-rules.md)).
- The kernel computes the **inverse** of every committed transaction, field by field. History is a list of inverses, not a diff of arrays.
- State modes ([ADR-0006](0006-state-modes.md)) only change the "apply" step: write back, keep locally, or emit only.

**Interceptors** are functions `(changes, next) => next(changes)` registered with `withChangeInterceptors()` or `injectChangeInterceptor()`. They run in the flow's injection context, in registration order, before the application's `(nodeChanges)` handlers. They replace xyflow's experimental middlewares.

**Guards** answer "may the user do this?" before a transaction is built: `canConnect` (xyflow's `isValidConnection`), `beforeConnect`, `beforeReconnect`, `beforeDelete`. Each exists as a function input on the compatible component and as a provider (`withGuards({ ... })`). Guards run in the flow's injection context, so they can call `inject()`; `beforeDelete` and the other `before*` guards may be asynchronous. Several guards compose: all must agree.

**Commands** are named operations with an availability signal: `viewport.zoomIn`, `viewport.fitView`, `selection.selectAll`, `selection.delete`, `selection.move`, `connection.cancel`, and whatever plugins add (`history.undo`, `clipboard.paste`). Buttons, context menus, tests and keys all execute the same command through `FlowCommands`; `canExecute` drives disabled states. Plugins register commands with `provideFlowCommand()`.

**The keymap binds chords to commands.** xyflow's key options (`deleteKeyCode`, `selectionKeyCode`, `multiSelectionKeyCode`, `panActivationKeyCode`, `zoomActivationKeyCode`) remain as inputs and feed the same `Keymap` service; applications and plugins add bindings with `withKeymap()` without colliding, because a chord resolves to exactly one command per flow.

**Outputs are derived, not hand-emitted.** `(selectionChange)`, `(nodesDelete)`, `(connect)` and the other outputs are produced from committed transactions and gesture phases in one place, the event hub behind `FlowEvents`, which also serves `injectFlowEvent()`.

## Consequences

- Undo and redo, collaboration, audit logging, validation and devtools are consumers of one stream with intent attached; none needs a hook inside a feature.
- Features become smaller: a gesture produces a transaction and is done.
- The application can still do everything xyflow allows (apply changesets itself in controlled mode, veto, rewrite), with the same change types.
- A transaction object and a commit step exist even for a single `updateNodeData`. It costs about 0.002 ms for one node and 0.06 ms for a hundred (WP-012).
- Programmatic calls are not coalesced implicitly, unlike React Flow's queue. Ten `setNodes` calls emit ten changesets unless wrapped in `transact()`. This is a documented deviation: Angular developers expect a signal write to be synchronous.

## Alternatives considered

- **Port xyflow's model as is** (change arrays, a batching queue, middlewares, scattered `onBefore*` callbacks). Familiar to React Flow users, but intent is lost and every plugin re-derives it.
- **A reducer and action log (Redux style).** Clear and replayable, but foreign to signal-based Angular and heavier for simple use; the transaction log gives the same benefits to those who want them.
- **Implicit batching per microtask.** Fewer emissions, at the price of reads that do not see writes, or of two kinds of state (pending and committed).
