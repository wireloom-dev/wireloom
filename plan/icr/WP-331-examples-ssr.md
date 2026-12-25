# WP-331: serve the example galleries through the SSR fixture, in an end-to-end suite

Status: done
Requested by: agent-331 on 2026-12-24
Blocks: "without hydration errors when served through the SSR fixture" (US-331-04), in part

## Need

`apps/ssr-fixture` has its own routes and `e2e/` is not a path of a gallery work package. A gallery can neither add its
pages to the fixture nor add a browser suite over the built examples application. The same holds for WP-332 to WP-336.

## Smallest change that would work

A server build of the examples application, or the generated registry (`tools/examples/generate-routes.mjs`) also used by
`apps/ssr-fixture`, and one suite `e2e/examples` that opens every entry with `expectHydrates` of `e2e/ssr`.

## Alternatives considered

Do nothing: each gallery proves it in its own spec, see below. That spec does not run a production server, and runs
under jsdom in `verify`.

## Meanwhile

`examples/basics/pages.spec.ts` renders each page with `renderApplication`, takes it over with client hydration in the
same document, and fails on a replaced element or anything on the console. It runs in `ng test examples`, so in `verify`.
It was also run in Chromium: `ng test examples --include "**/basics/*.spec.ts" --browsers chromiumHeadless`.
It turns incremental hydration off, because event replay needs a script that the server puts into the page to have run.

## Outcome

Accepted 2026-12-24. The suite `e2e/examples` comes from the branch `chore/examples-suite`; the server for the examples is asked of WP-301, which builds the fixture.

Done, checked in the review of WP-310: see `e2e/examples/playwright.config.ts`.
