# Undo and redo

`wlHistory` on the flow remembers each committed step and takes it back. It keeps the inverse the step came with, so it costs what changed and not what the diagram holds.

::sample plugins/history/editor.ts

::example history-undo-redo

## Buttons, keys and menus

| Way | Undo | Redo |
|---|---|---|
| Key | `Mod+z` | `Mod+Shift+z`, `Control+y` |
| Command | `history.undo` | `history.redo` |
| In a component inside the flow | `injectHistory().undo()` | `injectHistory().redo()` |
| In the template | `#history="wlHistory"` | `#history="wlHistory"` |

`Mod` is Command on macOS and Control elsewhere. `canUndo` and `canRedo` are signals, and `canExecute('history.undo')` of the commands says the same. Bind other keys with `withKeymap()`, see [Commands and keys](/guides/commands-and-keys).

In a text field the keys belong to the browser.

Put `wlHistory` on `<wl-flow-provider>` where there is one. On the flow inside of it the commands work and the keys do not, and the flow says so in development.

**Two flows on one page** both hear a key pressed anywhere on it. Set `keyScope="element"` on them, and only the one with the focus answers.

## What a step is

One committed transaction is one step: a whole drag, a deletion with the edges that went with it, everything inside one `transact()`.

| Origin | Recorded |
|---|---|
| `user`, `api`, `agent` | yes |
| `remote`, what another participant did | never |
| `history`, what undo and redo write | never |

The sizes the browser measures are not recorded either.

A selection alone is no step. Undo restores it together with the step around it, and it does not cost you the redo.

| Input | Does |
|---|---|
| `historyLimit` | How many steps are kept, 100 by default. The oldest one goes first. |
| `historyFilter` | Returns `false` for a transaction that shall not be a step. `meta.origin` and `meta.label` tell what it is. |
| `historyGroup` | Returns `true` when a transaction belongs to the step before it. The third parameter is the time between them in milliseconds. |

By default [`joinKeyMoves`](/reference/plugins-history#joinKeyMoves) joins the moves of an arrow key that follow each other within a second, and [`joinFieldEdits`](/reference/plugins-history#joinFieldEdits) what is typed into one field of the `data` of a node. Your own rule replaces both, so call them in yours to keep that.

## What undo leaves alone

Undo takes back what the step wrote, field by field, where it still has the value the step gave it. What somebody has written since stays:

- **Another participant.** You move a node and a colleague renames it: undo moves it back and keeps the name. If the colleague has moved it as well, their position stays.
- **Transactions your filter rejects.**
- **Your own writes to the array** you have bound with `[(nodes)]`, or with `[nodes]` and `(nodesChange)`. With `defaultNodes` there is no such array: all changes go through the flow and are steps.

When nothing of a step is left, undo goes on to the one before. A child or an edge that would be left without its node goes with it, and redo brings it back.

While a drag still runs, undo does not touch the nodes in it and does nothing.

## Your own writes

A write to the signal you have bound is not a transaction. It has no inverse, so it is **not a step**, and undo does not take it back. To make a change undoable, go through the instance:

::sample plugins/history/rename.ts

After you have loaded another document, call `clear()`. The steps of the old one mean nothing in the new one.

A flow with `controlled` commits no transactions, because your application decides what becomes of a change. There is nothing to undo there; keep the history where you keep the state.

## Agents

An [agent](/guides/agents) can call both commands, and what an agent does is a step the user can take back. The reverse is true too: an agent can undo a step of the user. Leave the commands out with `expose` of `withAgentTools()` if it should not.

## On the server

There is nothing to undo on the server, so the buttons are rendered disabled, and hydration takes them over.
