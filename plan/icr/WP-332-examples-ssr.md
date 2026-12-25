# WP-332: serve the node examples through the SSR fixture

Status: done
Requested by: agent-332 on 2026-12-24
Blocks: "each example renders [...] without hydration errors through the SSR fixture" (US-332-05), in part

## Need

`apps/ssr-fixture` has its own routes and `e2e/` is not a path of this work package. The same need as
`WP-331-examples-ssr.md`, which describes the change; one outcome serves both.

## Meanwhile

`examples/nodes/pages.spec.ts` renders each page with `renderApplication`, takes it over with client hydration in the same
document, and fails on a replaced element or anything on the console.

## Outcome

Accepted 2026-12-24, together with `WP-331-examples-ssr`.

Done, checked in the review of WP-310: see `e2e/ssr/examples.spec.ts`.
