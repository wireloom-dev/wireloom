# WP-301: the toolbar of a node that is not measured yet is shown in the wrong place

Status: done
Requested by: agent-301 on 2026-12-24
Blocks: US-301-02 (nothing jumps on the client-measured route) for toolbars

## Need

A node without a size is hidden until it is measured, so that nothing jumps. Its toolbar is not hidden. With
`[isVisible]="true"` the server HTML shows it around a node of no size in a viewport that is not fitted, and it jumps
to its place after the first measurement. React Flow has no toolbar on the server at all.

## Smallest change that would work

`packages/core/node-toolbar/node-toolbar.ts`, in `placement`, after the check of `geometry`:

```ts
const node = this.nodes.internalNode(id);
// Such a node is hidden until it is measured.
if (!node || !nodeHasDimensions(node)) return undefined;
```

Tried and reverted: `/measured-toolbar` shows nothing of a node before it is measured, toolbars of sized nodes are
still in the server HTML, and the tests of the kit pass.

The same can happen to a label an application places itself with `*wlPortal`: `labelPosition()` of an edge without a
path is `0, 0`. The signs of `apps/examples` → `declarative-custom-edge` are seen at the corner of the flow first. An
`@if (edge.path())` around the portal cures it there, and the guide should say so.

## Alternatives considered

`visibility: hidden` on the toolbar until then: its elements would be kept through the hydration, at the price of
content in the HTML that nobody sees.

## Meanwhile

`e2e/ssr/known-findings.ts` has both toolbars of `/measured-toolbar`.

## Outcome

Accepted 2026-12-24, as proposed. A hidden node is never measured and still counts with its position, as before. `wl-edge-toolbar` had the same fault inside a headless edge, and now waits for the end points of the edge around it. `docs/architecture/public-api.md` has the sentence about `@if (edge.path())`, and the example uses it.

Done, checked in the review of WP-310: see `packages/core/node-toolbar/node-toolbar.ts`.
