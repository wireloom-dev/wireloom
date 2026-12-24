# Accessibility

## What the kit does

- Nodes and edges are focusable. Enter or Space selects, Escape cancels, Backspace deletes (`[deleteKeyCode]`).
- Arrow keys move selected nodes; with Shift in bigger steps.
- Moves are announced to screen readers, and the focused node is scrolled into view.
- Controls and minimap have names.

Switches: `[nodesFocusable]`, `[edgesFocusable]`, `[autoPanOnNodeFocus]`, `[disableKeyboardA11y]`.

## What you do

- Give each node and edge an `ariaLabel` that says what it is.
- Translate the built-in texts with `withMessages()`, or `[ariaLabelConfig]` on one flow.
- In the declarative mode, write `tabindex="0"` and the roles yourself; the headless directives add none.
- Name the buttons in your custom nodes, and keep a visible focus style when you restyle.

::sample accessible-flow.ts

## Limits

The automated checks of this project scan the flows with axe and drive them with a keyboard. No screen reader has been run against them. Test with the ones your users have.

::example a11y
