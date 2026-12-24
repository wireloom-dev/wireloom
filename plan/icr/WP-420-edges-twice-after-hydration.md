# WP-420: edges are in the page twice after hydration with `onlyRenderVisibleElements`

Status: done
Requested by: agent-420 on 2026-12-24
Blocks: nothing, the example page of WP-420 goes around it

## Need

A server-rendered flow with `onlyRenderVisibleElements`, `[width]` and `[height]`, and nodes with sizes and `handles` (what `docs/guides/ssr-and-hydration.md` asks for) keeps every edge of the server and makes each one again. In my page the server sent 51 nodes and 40 edges, and four seconds after the hydration there were 80 edges in the page. The nodes are right. Angular reports nothing.

It is not the spatial index: it is the same with the default one, in a page that imports nothing of the plugin. Without `onlyRenderVisibleElements` the same page is right: 360 edges from the server, 360 afterwards, none left with an `ngh`.

## Cause

Likely, and not proved: the size of the viewport is 0 by 0 until `FlowMeasurer` writes it after the first render (`default-flow-measurer.ts`, `writeContainerSize`). `edgesInView` in `default-spatial-service.ts` keeps only edges with `getOverlappingArea(rect, box) > 0`, which is none for an empty view. So the first pass of `EdgeRenderer` in the browser has no edges, and Angular finds no view to match the ones of the server with.

## Smallest change that would work

1. A page in `apps/ssr-fixture` with the flow above, so that `e2e/ssr` sees it. No page there has these options together today.
2. In `ViewportState`, start with the `width` and `height` of the options when both are given, and not with 0 by 0. I have not tried this.

## Alternatives considered

An entry in `KNOWN` of `e2e/ssr/known-findings.ts` for my page: it would hide the fault.

## Meanwhile

The example page starts with one group that is all in view and without `handles`, and loads the large graph in the browser. The guide tells people not to put a very large graph into the first page.

## Outcome

Accepted. It is repaired on a branch of its own, `fix/edges-after-hydration`, with a page in `apps/ssr-fixture` first.

Done. It needs `provideFlow()` on a component above the flow: there an effect wrote the size before the flow had its inputs, so the first pass in the browser saw 0 by 0, and `listsOf` then gave the list another object, which left the elements of the server in the page. Nodes were doubled too. `ViewportState.size` is worked out from the options until the flow is measured, and a list that was empty keeps its object. Twenty pages in `apps/ssr-fixture` have these options together, and every page is checked for a node or an edge that is there twice.
