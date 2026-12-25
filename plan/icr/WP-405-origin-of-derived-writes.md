# WP-405: a transaction origin for what a plugin derives

Status: done
Requested by: agent-405 on 2026-12-24
Blocks: nothing, nice to have

## Need

When an application writes its array of nodes, the edges need new ways afterwards. The routing commits them in a transaction of its own. A history must not record that one: nobody did it, and recording it would also empty the redo stack. `TransactionOrigin` has no word for "computed from the state". The routing uses `history`, because that is what `WlHistory` and the automatic layout leave out. It works, but it is a borrowed name: a listener that wants to know about undo and redo hears of these writes too. The label `route` tells them apart.

## Smallest change that would work

`packages/kernel/src/lib/model/transaction.ts`:

```diff
- * participant (`remote`), undo and redo (`history`), or software that acts through tools (`agent`).
+ * participant (`remote`), undo and redo (`history`), software that acts through tools (`agent`), or a plugin
+ * that computes something from the rest of the state, such as the ways of edges (`derived`).
  */
-export type TransactionOrigin = 'user' | 'api' | 'remote' | 'history' | 'agent';
+export type TransactionOrigin = 'user' | 'api' | 'remote' | 'history' | 'agent' | 'derived';
```

The type test beside it gets the same word. In `packages/plugins/history/wl-history.ts`, `record()` leaves out `derived` as it does `history`. In `packages/routing/src/flow-routing.ts`, `catchUp()` commits with `origin: 'derived'`, and two tests expect that.

## Alternatives considered

- Do nothing: works today. Whoever listens for `history` has to look at the label as well.
- A `historyFilter` of each application: the redo stack would be lost until the application knows about it.

## Meanwhile

The routing commits with the origin `history` and the label `route`. A test with the real `WlHistory` is in `apps/examples/src/app/examples/routing/routing-history.spec.ts`.

## Outcome

Accepted as proposed. It changes a type of the kernel, the history and the routing, so WP-310 applies it in its API review. Until then the label `route` tells these writes apart.

Done 2026-12-24 in WP-310 as proposed. The automatic layout does not treat `derived` as it does `history`: ways of edges bring no positions with them, so a layout that is due still runs.
