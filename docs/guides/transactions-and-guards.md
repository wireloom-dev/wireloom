# Transactions and guards

Every change of nodes and edges is a transaction, whether it comes from a drag, a key, your code or an agent. A transaction has an origin: `user`, `api`, `remote`, `history`, `agent` or `derived`.

## Group changes

`flow.transact(() => { … })` makes one transaction of several calls: one changeset, one step for an undo plugin.

## Guards decide

| Guard | Asked | To say no |
|---|---|---|
| `canConnect` | while connecting, for each target | return `false` |
| `beforeConnect` | before a connection is added | return `false`; it may also return a changed edge |
| `beforeReconnect` | before an edge gets another end | return `false` |
| `beforeDelete` | before a deletion | return `false`, or the elements to delete |

Provide them with `withGuards()`, or bind `[isValidConnection]`, `[beforeConnect]`, `[beforeReconnect]` and `[beforeDelete]` on one flow. All but `canConnect` may return a promise, so a guard can open a dialog. A guard runs in the injection context of the flow.

## Interceptors rewrite

A change interceptor sees each transaction before the application does. Call `next` with the changes to let through; do not call it to drop them. Register it with `withChangeInterceptors()`, or in a component with `injectChangeInterceptor()`.

::sample guarded-editor.ts

## Live

Nothing is deleted before you answer. Select a node and press Backspace.

::example confirm-delete
