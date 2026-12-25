# Accessibility

What the kit does by itself, what is left to you, and how to give a headless flow the same. The number after a point is the success criterion of WCAG 2.2 behind it.

## What the kit does

| What | How | Criterion |
|---|---|---|
| Keyboard | Tab goes to each edge, each node, then what is beside the canvas. Enter or Space selects, Escape deselects, Backspace deletes (`[deleteKeyCode]`). The arrow keys move selected nodes, with Shift in bigger steps. | 2.1.1 |
| Minimap | With `pannable` it takes the focus, and the arrow keys move the view. | 2.1.1 |
| Focus | It can be seen in light, dark and forced colours, also on what is selected. A node or an edge outside the view is brought in. After a deletion with the keyboard the focus goes to the next node or edge. | 2.4.7, 2.4.11, 2.4.3 |
| Names | A node is named by its `ariaLabel`, else by a `data.label` that is text, else by its id. An edge is named by the ids of its nodes. The flow, the selection, the controls and the minimap have names. | 4.1.2 |
| Descriptions | Each node and edge says which keys work on it. | 3.3.2 |
| Announcements | Moves, selections, connections, deletions, and the zoom after a button of the controls. | 4.1.3 |
| Motion | With reduced motion the viewport is there at once, and animated edges stand still. | 2.2.2, 2.3.3 |
| Contrast | Texts and the selected edge pass. Lines and borders are stronger for who asks the system for more contrast. | 1.4.3, 1.4.1 |

`[nodesFocusable]`, `[edgesFocusable]`, `[autoPanOnNodeFocus]` and `[disableKeyboardA11y]` switch parts of it off.

With edges on a [canvas or WebGL](/guides/plugins-renderer-canvas) one tab stop leads through them. With `levelOfDetail`, zoomed far out, nodes have no elements: no screen reader finds them and `Tab` goes to none.

## Texts

Every text comes from one table. Replace it with `withMessages()` for the application or `[ariaLabelConfig]` for one flow (3.1.2). A message that depends on something is a function: `edge.ariaLabel` gets `id`, `source` and `target`. The direction of a move arrives as `up`, `down`, `left` or `right`, for you to translate. Keep the word `xyflow` in `attribution.ariaLabel`: it is what the link shows, and who speaks to the computer says what they see (2.5.3).

A `<wl-control-button>` with a command and no `ariaLabel` is named by the message `command.<id>`, else by the English title of the command.

::sample accessible-flow.ts

`node.a11yDescription.default` names the Delete key, as in React Flow, while the key by default is Backspace. Say the key you use.

## What you do

**Names**

- Give a node an `ariaLabel` when `data.label` does not say what it is (4.1.2).
- Name edges by what they connect, not by ids: an `ariaLabel` for each, or the message `edge.ariaLabel` (1.3.1).
- Name the flow with `aria-label` on `<wire-loom>` when the page has more than one (2.4.6). For a name that changes, use the message `flow.ariaLabel`; a binding `[attr.aria-label]` is overwritten.
- Announce what your own commands do: inject `FlowAnnouncer` inside the flow and call `announce()` (4.1.3).

**Custom nodes and edges**

- Use `<button>`, `<input>` and `<label>` for controls, and name each one (4.1.2). Put `wlNoDrag` on them, and `wlNoKey` where the arrow keys have a meaning of their own.
- Keep a visible focus when you restyle: do not remove the outline of `.angular-flow__node:focus-visible` without another sign (2.4.7).
- A label of an edge that can be clicked is a `<button>` in `<wl-edge-label>`.

**A way without dragging**

Some actions need a pointer: to connect, to reconnect, to resize, to move the canvas without a minimap. Dragging a node has the arrow keys, but no single click. The library has the commands and not the buttons, because it does not know where yours go (2.1.1, 2.5.7).

- Move: `command="selection.move"` and `command="viewport.panBy"` on a `<wl-control-button>`, with the distance in `[commandInput]`.
- Connect: a command that connects the two selected nodes. `[connectOnClick]`, on by default, connects with two clicks.
- Resize and reconnect: fields or commands that call `updateNode()` and `reconnectEdge()`.

**Order**

A node toolbar is drawn above the canvas and comes after all nodes in the tab order. Bind a key that goes to it (2.4.3).

**Targets and covers**

- Handles are 6 pixels wide, resize controls 5. Give them an area of 24 by 24 pixels (2.5.8).
- Panels, controls and the minimap lie on the canvas and can cover a node that has the focus. Put them where nodes are not, or let the user close them (2.4.11).

**Colours**

- The library cannot check the colours you set: text needs 4.5:1, lines and borders 3:1 (1.4.3, 1.4.11).
- The default edges, minimap nodes and dark borders have the colours of React Flow, which are below 3:1. [Theming](/guides/theming) has values that pass.
- `base.css` sets no colour for the text of edge labels. In dark mode, set one.
- Style the buttons you put on the flow, text and background, in both schemes. Safari may show light text on a light plain button.

This editor does all of it. The accessibility suite drives it with the keyboard and with single clicks.

::sample accessible-editor.ts

## Headless flows

The directives of `@wireloom/primitives` write no names, roles or texts. The markup is yours, and so is what it says.

| What | By the primitives | By you |
|---|---|---|
| Keys on a focused node or edge | yes | `tabindex="0"` on each (2.1.1) |
| Bringing the focused one into view | yes | |
| Names and roles | | `role="group"` and `aria-label` on nodes and edges, `role="application"` and `aria-label` on the flow (4.1.2) |
| Descriptions | the texts, `FlowAnnouncer.messages` | an element with the text, and `aria-describedby` (3.3.2) |
| Announcements | moves with the arrow keys, in `FlowAnnouncer.message` | a region with `aria-live` that shows it; `announce()` for the rest (4.1.3) |
| Focus after a deletion | | move it to the next element (2.4.3) |
| Focus style | | a rule for `:focus-visible` (2.4.7) |
| Reduced motion | viewport | your own animations (2.2.2) |

::sample accessible-headless-flow.ts

## What is checked

The suite in `e2e/a11y` runs in Chromium, Firefox and WebKit, and a failure blocks a merge.

| Requirement | Test |
|---|---|
| no violation of axe in light, dark and forced colours; contrast of what axe cannot judge | `scan.spec.ts` |
| names, and no English left in a translated flow | `names.spec.ts` |
| every action by keyboard, the focus order, a visible focus, announcements | `walkthroughs.spec.ts` |
| reduced motion | `motion.spec.ts` |
| the two samples above | `guide.spec.ts` |

No screen reader has been run against the library. Test with the ones your users have.

::example a11y
