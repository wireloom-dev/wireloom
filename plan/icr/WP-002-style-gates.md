# WP-002: run the stylesheet gates in `pnpm verify`, and lint component encapsulation

Status: done
Requested by: agent-002 on 2026-12-23
Blocks: nothing today; without it the gates of WP-002 are not enforced by CI

## Need
`tools/styles` holds the stylelint configuration and the tests of the stylesheets, including the drift check at the
pin. `package.json` and `tools/build/verify.mjs` are shared, so nothing runs them in `verify` or CI. US-002-05 also
asks for a lint rule that library components use `ViewEncapsulation.None`; `tools/lint` only forbids `styles`.

## Smallest change that would work
1. `package.json`, scripts:
   `"lint:styles": "stylelint -c tools/styles/stylelint.config.mjs \"packages/*/styles/**/*.css\""` and
   `"test:styles": "node --test \"tools/styles/*.test.mjs\""`.
2. `tools/build/verify.mjs`, steps: `['styles lint', 'pnpm run lint:styles']` after `lint`, and
   `['styles', 'pnpm run test:styles']` after `build` (the tests need the Playwright Chromium that CI already has).
3. `tools/lint/config.mjs`, for the library globs: a `no-restricted-syntax` selector that rejects a `@Component`
   whose metadata has no `encapsulation: ViewEncapsulation.None`.

## Alternatives considered
Do nothing: the rules hold only while somebody remembers to run them.

## Meanwhile
`tools/styles/styles.test.mjs` runs stylelint itself and scans the library packages for component styles and
encapsulation, so one command, `node --test "tools/styles/*.test.mjs"`, checks everything.

## Outcome

Accepted 2026-12-23, all three parts as proposed.

Done, checked in the review of WP-310: see `package.json`.
