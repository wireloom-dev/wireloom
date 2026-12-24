# Copy and paste

`wlClipboard` on the flow copies the selected nodes with everything inside them and the edges between them. A paste gives all of it new ids and is one step for [undo](/guides/plugins-history).

::sample plugins/clipboard/editor.ts

::example clipboard-copy-paste

## Buttons, keys and menus

| What | Key | Command | In a component inside the flow |
|---|---|---|---|
| Copy | `Mod+c` | `clipboard.copy` | `injectClipboard().copy()` |
| Cut | `Mod+x` | `clipboard.cut` | `injectClipboard().cut()` |
| Paste | `Mod+v` | `clipboard.paste` | `injectClipboard().paste()` |
| Duplicate | `Mod+d` | `clipboard.duplicate` | `injectClipboard().duplicate()` |

`Mod` is Command on macOS and Control elsewhere. In the template, `#clipboard="wlClipboard"` gives you the same methods. Each one returns a promise with the ids of the nodes and edges it was about: copied, deleted or added. Bind other keys with `withKeymap()`, see [Commands and keys](/guides/commands-and-keys).

In a text field the keys belong to the browser. So do copy and cut while a text of the page is selected, and all but paste while no node is selected.

Put `wlClipboard` on `<wl-flow-provider>` where there is one. On the flow inside of it the commands work and the keys do not, and the flow says so in development.

**Two flows on one page** both hear a key pressed anywhere on it. Set `keyScope="element"` on them, and only the one with the focus answers. A click on an empty place gives a flow the focus only if it can have it, so add `tabindex="-1"` as well.

## What is copied

- The selected nodes and all their children, whether the children are selected or not.
- The edges with both ends among these nodes. A selected edge to another node stays out.
- The nodes as they are at that moment. Later changes do not reach the copy.

Plain objects and arrays in `data` are copied. A function, a `Date` or an instance of a class is shared with the original as long as you paste on the same page.

**Cut** deletes as the delete key does: a node with `deletable: false` stays, and `beforeDelete` is asked. The copy is made in any case.

## Where a paste goes

| Situation | Place |
|---|---|
| You call `paste({ position })` | The middle of the nodes is at `position`, in flow coordinates. |
| The pointer is over the flow | The middle is at the pointer. |
| Otherwise, in the flow it was copied from | Beside the originals. After a cut, in their place. |
| Otherwise, in another flow | In the middle of what is visible. |

Pasting again at the same place moves each copy a little further. With `snapToGrid` the copies move by whole steps of the grid.

A child that was copied without its parent is pasted at the top level. `duplicate()` always puts the copy beside the original, and a child stays in its parent.

| Input | Does |
|---|---|
| `clipboardOffset` | How far beside the original a copy is, 20 by default. |
| `clipboardPlacement` | `'offset'` ignores the pointer. The default is `'pointer'`. |
| `clipboardFilter` | Gets what is about to be pasted, and returns it, a part of it, or `null` for nothing. |
| `systemClipboard` | `false` keeps the copies on this page. |

The ids come from `withIdFactory()` if you have set it. An id that is taken gets a number behind it. The rules of your flow for connections apply to pasted edges too: one they reject is left out.

## Between tabs, and without permission

A copy goes to the clipboard of the system as a text, so you can paste it into a flow in another tab or window. The browser decides whether a page may use that clipboard. It needs HTTPS or `localhost`, and it may ask the user when you paste.

| The browser | What happens |
|---|---|
| has no clipboard, or refuses to write | The copy is kept in memory. All flows of the page can paste it, other tabs cannot. |
| refuses to read | A paste takes what was copied last on this page. |
| has something newer that is not from a flow | Nothing is pasted. |

None of these throws. With `[systemClipboard]="false"` the browser is never asked.

## What comes from outside

Any page and any program can write to the clipboard of the system. So a text that was not copied on this page is checked before it is pasted:

- It has to be a flow that is in order. One wrong field, a position that is not finite, or too much of anything, and nothing is pasted. The console says why in development.
- `style`, `labelStyle`, `labelBgStyle`, `domAttributes` and `dragHandle` are left out, because they could run a script or cover your page. Use `className` for what shall look the same in the other tab.
- Fields the library does not know are left out. Your own belong in `data`.

**`data` is passed on as it is.** The library cannot know what yours should look like, so check it in `clipboardFilter` when the second parameter is `true`, as in the sample above. A node that puts `data` into `innerHTML` or a link is as unsafe with a paste as with any other input.

## Your own state

A paste is a transaction. With `controlled` your application gets the changes and decides.

An [agent](/guides/agents) can call all four commands, and what it pastes is marked as its own. It can overwrite what the user has copied. Leave the commands out with `expose` of `withAgentTools()` if it should not.

There is no clipboard on the server: nothing can be copied or pasted there, and hydration turns the buttons on.
