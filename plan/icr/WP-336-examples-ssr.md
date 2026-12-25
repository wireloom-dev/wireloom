# WP-336: the smoke tests of the examples render on the server in the spec, not in the SSR fixture

Status: done
Requested by: agent-336 on 2026-12-24
Blocks: US-336-05 in part
Concerns: `apps/ssr-fixture` (integrator)

## Need

US-336-05 asks for no console output and no hydration error "when served through the SSR fixture". The fixture does
not serve the pages of `apps/examples`, and it is outside the paths of this package. The same as
`WP-331-examples-ssr.md`, `WP-332-examples-ssr.md` and `WP-335-examples-ssr.md`; one answer closes all four.

## Smallest change that would work

The fixture renders every route of the generated registry, or the examples application gets a server build that the
browser suite uses.

## Alternatives considered

The spec of the group: `renderApplication` and client hydration of that HTML in the test runner.

## Meanwhile

`advanced/pages.spec.ts` does that for each page.

## Outcome

Accepted 2026-12-24, together with `WP-331-examples-ssr`: the server suite of WP-301 opens every page of the registry.

Done, checked in the review of WP-310: see `e2e/ssr/examples.spec.ts`.
