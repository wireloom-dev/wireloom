# WP-334: a browser suite for the pages of the examples

Status: done
Requested by: agent-334 on 2026-12-24
Blocks: "each example ... no hydration errors through the SSR fixture" as a test that runs in a browser (WP-334,
US-334-05)

## Need

The same as `WP-333-examples-smoke.md`, on the branch of WP-333: this package owns
`apps/examples/src/app/examples/interaction/**` only, so there is no place for a browser test of its pages, and the SSR
fixture has one page. `interaction/pages.spec.ts` renders each page with `renderApplication` and hydrates it under
jsdom instead.

## Smallest change that would work

One `e2e/examples` suite for both packages. Behaviour that jsdom cannot show and that was checked in Chromium on this
branch with a temporary spec (24 tests, then removed), which the suite should keep:

- click distance: a short drag on the pane pans at threshold 0 and is a click at 60, with the view unchanged;
- drag and drop: an item of the palette, dragged with `dragTo`, becomes a node centred on the point of the drop;
- a11y: focusing a node outside of the view moves the viewport, and does not with `autoPanOnNodeFocus` off;
- interactive minimap: a drag on the minimap pans, a click on one of its nodes is reported;
- touch device: two clicks on two handles connect; lasso: the line is drawn while the pointer is down and the view
  does not pan;
- confirm delete: a modal dialog, with Escape keeping everything.

And no console output on any page.

## Outcome

Accepted 2026-12-24, together with `WP-333-examples-smoke`.

Done, checked in the review of WP-310: see `e2e/examples/interaction.spec.ts`.
