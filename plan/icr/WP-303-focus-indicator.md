# WP-303: a focus indicator that selection and forced colours do not remove

Status: done
Requested by: agent-303 on 2026-12-24
Blocks: US-303-03, "the focused element has a visible focus indicator" (gaps G2, G3)

## Need

The theme draws focus and selection alike, and takes the outline of the browser away:

- a selected node and a selected edge look the same with and without the focus (WCAG 2.4.7);
- in forced-colours mode the browser drops `box-shadow`, so a focused node that can be selected shows nothing at all.

Upstream's theme does the same, so this is a change of the design and a deviation from React Flow's look.

## Smallest change that would work

`packages/core/styles/style.css`, in the second `@layer xyflow` block, at the end:

```css
  /* Not upstream's: its focus looks like its selection, and forced colours drop the shadow. */
  .angular-flow__node.selectable:focus-visible {
    outline: 2px solid Highlight;
    outline-offset: 2px;
  }

  .angular-flow__edge.selectable:focus-visible .angular-flow__edge-path {
    stroke-width: 3;
  }
```

`Highlight` is a system colour, so it follows both themes and the forced palette. The same two rules belong in
`base.css`.

## Alternatives considered

Restyling the selection instead: it changes what every user of a pointer sees.

## Meanwhile

`e2e/a11y/known-findings.ts` (`invisibleFocus`) lists the three elements. With the diff applied they become visible,
the walkthroughs fail for "gone", and the entries have to be removed in the same commit.

## Outcome

Accepted 2026-12-24 as proposed, in all three stylesheets. It shows for the keyboard only (`:focus-visible`), so the look with a pointer stays the one of React Flow.

Done, checked in the review of WP-310: see `packages/core/styles/base.css`.
