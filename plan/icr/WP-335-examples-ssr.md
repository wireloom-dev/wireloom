# WP-335: serve the composition examples through the SSR fixture

Status: done
Requested by: agent-335 on 2026-12-24
Blocks: "each example renders [...] without hydration errors through the SSR fixture" (US-335-05), in part

## Need

`apps/ssr-fixture` has its own routes and `e2e/` is not a path of this work package. The same need as
`WP-331-examples-ssr.md`, which describes the change; one outcome serves both.

## Meanwhile

`examples/composition/pages.spec.ts` renders each page with `renderApplication`, takes it over with client hydration in the same
document, and fails on a replaced element or anything on the console.

## Outcome

Accepted 2026-12-24, together with `WP-331-examples-ssr`: the server suite of WP-301 opens every page of the registry.

Done, checked in the review of WP-310: see `e2e/ssr/examples.spec.ts`.
