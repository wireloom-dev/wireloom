# WP-100: a draft of the entity state for `transact`, and four sentences the contracts leave open

Status: done
Requested by: agent-100 on 2026-12-23
Blocks: nothing in WP-100 (it works on the contracts as they are, see Meanwhile). WP-101 and WP-102 should have points 1 and 3 before they write `apply`.

## Need

1. **`transact` has to show writes it has not made.** Inside `transact` a read sees the writes before it, in every state mode; when the function throws, or an interceptor drops them, nothing has changed; and the changeset is emitted before the state applies it. So the writes go into the state, are taken back, pass the pipeline, and are applied. With `apply` alone,
   - the state cannot tell a draft from a write, so it writes the array of the application back (`[(nodes)]` emits an array that may never become true, and a `controlled` flow emits one at all),
   - taking back with an inverse gives equal objects, not the same ones. That breaks "keep their identity until their content changes" for a write that was refused, and in controlled mode the state no longer holds the objects of the application.
2. **`FlowDiagnostics` cannot see whether `injectFlowEvent('flowError', …)` was called**, which its contract asks for: `FlowEvents` tells nobody about its handlers.
3. **When a live transaction ends** nobody tells the state, although a write-back that waited for the frame is due at the commit (ADR-0021).
4. **A handler of an output that throws** cannot stop a write: `OutputEmitterRef.emit` catches the error and gives it to the `ErrorHandler`. `FlowTransactions` promises the opposite, `FlowEvents` says it right.
5. **Two arrays.** `initialNodes` of `<wl-flow-provider>` and the array of the flow inside are two calls of `connectArray`. The contract does not say what the second one means.

## Smallest change that would work

`contracts/nodes-state.ts`, and the same in `contracts/edges-state.ts`:

```ts
  /**
   * Starts a draft, for `transact`. For `FlowTransactions` only. Until it ends, `apply` is for readers
   * inside the function: nothing is written back to an array or a directive.
   *
   * @returns ends the draft and puts back what was there before, the very same objects in the same order
   */
  abstract draft(): Unregister;
```

`testing-internal/fake-state.ts`, in `FakeNodesState` (and with `edges` in `FakeEdgesState`):

```ts
  override draft(): Unregister {
    const before = this.nodes();
    return () => {
      this.write(before);
    };
  }
```

`contracts/flow-events.ts`:

```ts
  /**
   * How many handlers a channel has. The output of a flow is one of them.
   *
   * @param name - the channel
   */
  abstract handlers(name: FlowEventName): number;
```

Documentation only:

- `NodesState.apply`, `EdgesState.apply`: "Called with an empty list when a live transaction that wrote here has been committed: a write-back that waited for the frame is due now. `isLive` is already `false` for its elements."
- `FlowTransactions`, first invariant: "A write that throws in an interceptor has changed nothing. An error of a handler is reported (see `FlowEvents`), and the write goes on with the changeset as the handler left it."
- `FlowTransactions`, `LiveTransaction.rollback`: "The application is told with a changeset and `transactionFrame`; interceptors are not asked, and what a handler changes in the changeset has no effect outside `controlled`."
- `NodesState.connectArray`, `EdgesState.connectArray`: "Several arrays may be connected. The one whose `sync()` last found an array, bound or initial, fills the state; one that has none leaves it alone. `<wl-flow-provider>` connects its `initialNodes` this way."

## Alternatives considered

- **Do nothing.** `NodesState` can ask `openMeta()` in `apply`: it is defined exactly while a draft is written or taken back. That solves the write-back, not the identity.
- **A flag on `apply`.** Two calls that have to match, and the state still has to remember what to put back.
- **A second state for reads inside `transact`.** Every method that reads would need it.
- **Always print errors in development** instead of `handlers()`. Simpler; then US-100-10 ("logged in development when I do not listen") has to change.

## Meanwhile

WP-100 writes a draft with `apply` and takes it back with `apply` of the inverse; `openMeta()` is defined while it does. It calls `apply([])` at the end of a live transaction. The console hears every error in development. With the change accepted, `draft()` replaces one function in `state/transactions` and `handlers()` one condition in `diagnostics`.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/contracts/nodes-state.ts`.
