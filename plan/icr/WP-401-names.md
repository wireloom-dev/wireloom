# WP-401: names of the history plugin, and four lines in shared files

Status: done
Requested by: agent-401 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary has the commands `history.undo` and `history.redo`, but not the names the plugin exports. Two guides outside my paths say something that is no longer the whole truth, and a guide can only embed an example that `apps/docs/src/app/examples.ts` lists.

## Smallest change that would work

1. `docs/architecture/glossary.md`, a section for the plugins:

   | Name | Meaning |
   |---|---|
   | `WlHistory`, `[wlHistory]`, `#x="wlHistory"` | The directive that gives a flow undo and redo. Inputs `historyLimit`, `historyFilter`, `historyGroup`. |
   | `injectHistory()`, `FlowHistory` | `undo`, `redo`, `canUndo`, `canRedo`, `clear`. |
   | `HistoryFilter`, `HistoryGroup` | Whether a transaction is a step, and whether it belongs to the step before it. |
   | `joinKeyMoves` | The grouping by default: arrow-key moves that follow each other within a second. |

2. `docs/guides/from-foblex-flow.md`, line 28: `not in the library; a change interceptor sees every transaction` becomes `` `wlHistory` of `@wireloom/plugins/history`, see [Undo and redo](/guides/plugins-history) ``.

3. `docs/guides/plugins/writing-a-plugin.md`, after "A command with a key and a tool": "`keymap.bind()` is the strongest level: an application cannot rebind it with `withKeymap()`. Provide `FLOW_KEY_BINDINGS` with `builtIn: true` for a key it should be able to change."

4. `apps/docs/src/app/examples.ts`, so that the guide can show the example live:

   ```ts
   'history-undo-redo': () => import('../../../examples/src/app/examples/history/history-undo-redo/history-undo-redo'),
   ```

   Then replace the sentence "A page with buttons, ..." in `docs/guides/plugins/history.md` by `::example history-undo-redo`. Every plugin will need such a line, so the list could be generated from the guides instead. I have not tried the embed.

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the golden `api/plugins-history.api.md`.

## Outcome

Accepted 2026-12-24. The names stand as they are and are in the glossary, and both guides are corrected. Instead of a line in `examples.ts` for each plugin, `pnpm examples:generate` now writes the list from the `::example` lines of the guides (`apps/docs/tools/examples.mjs`, output ignored by git), and `examples.ts` is gone.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
