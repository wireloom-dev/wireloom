# WP-320: run the tests of the documentation site in verify

Status: done
Requested by: agent-320 on 2026-12-24
Blocks: nothing. The build already fails on a broken guide or sample and on an undocumented export; this adds the tests of that and the browser check of US-320-08.

## Need
`apps/docs/tools/content.test.mjs` (what fails the build) and `apps/docs/src/e2e` (every page prerenders and hydrates without console output) are run by nothing.

## Smallest change that would work
```diff
--- a/package.json
-    "build:apps": "... && ng build bench && ng build docs && pnpm -C apps/reference build",
+    "build:apps": "... && ng build bench && ng build docs && ng build docs --configuration development --output-path dist/docs-development && pnpm -C apps/reference build",
-    "e2e": "node tools/build/e2e.mjs parity ssr a11y bench conformance declarative examples",
+    "e2e": "node tools/build/e2e.mjs parity ssr a11y bench conformance declarative examples && playwright test -c apps/docs/src/e2e/playwright.config.ts",
--- a/tools/build/verify.mjs   (second stage, after the build)
     ['contracts', 'node tools/build/check-contracts.mjs'],
+    ['docs: tests', 'node --test apps/docs/tools/content.test.mjs'],
```

The three commands were run here as written (two builds, 36 browser tests in Chromium, 7 node tests); the files themselves are unchanged.

## Alternatives considered
Move the suite to `e2e/docs/`: the path is not owned by WP-320. Do nothing: a page that stops hydrating is found by hand.

## Meanwhile
Run them by hand; the commands are at the top of `apps/docs/src/e2e/playwright.config.ts`.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `package.json`.
