# Context menus

`@wireloom/plugins/context-menu` gives nodes, edges, the pane and the selection a menu of their own, whose entries are commands. It draws no look: you write the menu, and style it.

| Part | Where | What it does |
|---|---|---|
| `[wlContextMenu]` | on `<wire-loom>`, `<wl-flow-provider>` or `[wlFlow]` | opens your template for what was right-clicked |
| `wlMenu` | on the element of the menu | roles, keys, focus and position |
| `button[wlMenuItem]` | an entry | runs a command, shows its key, follows `canExecute` |

The selector names `wl-flow-provider` because a plugin that [provides something](/guides/plugins-writing-a-plugin) has to sit there. This one only registers, so it works on the flow as well, inside a provider or not. A headless flow needs `<div wlPortalOutlet="root">`.

::sample plugins/context-menu/task-menu.ts

`[wlContextMenu]` takes one template for every menu, or one per kind: `node`, `edge`, `selection`, `pane`. A kind without a template keeps the menu of the browser, and so does a text field inside a node.

## What the menu is about

The command of an entry gets the target of the menu as its input, and `(activate)` tells it too. `menu.target()` reads it in the template.

| Field | Value |
|---|---|
| `kind` | `node`, `edge`, `selection` or `pane` |
| `nodes` | the node of a node menu, the selected nodes of a selection menu |
| `edges` | the edge of an edge menu, the selected edges of a selection menu |
| `position` | where the menu was asked for, in flow coordinates |

`[wlMenuInput]` gives a command another input.

**The selection.** A right click selects and deselects nothing. The menu of a node is about that node alone, whether it is selected or not, also when others are selected. The menu of the selection is the one of the box around the selected nodes, which a selection rectangle makes. So write commands that act on their input. `selection.delete` acts on the selection, which may be something else than what was clicked.

## Entries

- With the id of a command, an entry is disabled while `canExecute` is false. `canExecute` does not know the target; for what depends on it, bind `wlMenuDisabled`.
- It shows the first key bound to the command, in a `<kbd>`, and names it in `aria-keyshortcuts`. A binding with an input or a condition of its own is left out. A command that has a key is run without an input there, so it has to have an answer for that, such as the selection.
- A disabled entry is focusable and does nothing. Use `(activate)` and not `(click)` for your own code: a click reaches a disabled entry.

## Opening and closing

The menu opens by a right click, by a long press on a touch screen, and by `Shift+F10` or the context menu key on a focused node, edge or selection. The keys are heard by the plugin, because not every system makes a `contextmenu` event of them; your `(nodeContextMenu)` is not told of those.

It closes when an entry is chosen, on `Escape` and `Tab`, when the focus leaves it, when the viewport moves or the flow changes its size, and when its node or edge is deleted or hidden. A right click elsewhere moves it. The focus goes back to the element it was opened from, or to the flow when that element is gone or was moved out of sight.

## Keys and assistive technology

The menu follows the WAI-ARIA menu pattern: `menu` and `menuitem`, one tab stop, the arrow keys, `Home`, `End` and the first letter of an entry. Name it with `aria-label`. Put `role="separator"` between groups. Submenus, check boxes and radio entries are not part of it.

## Position

The menu opens at the pointer, or in the middle of the focused element, and stays inside the flow; near a border it opens the other way. In a right-to-left page it opens to the left. It is a popover in the top layer, so no panel or minimap covers it. A menu larger than the flow scrolls.

## Server rendering

No menu is open on the server, so nothing of it is in the page, and there is nothing to hydrate.
