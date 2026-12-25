# WP-402: a test of the history plugin fails in WebKit

Status: done
Requested by: agent-401 on 2026-12-24
Blocks: the end-to-end suite of the examples with `E2E_BROWSERS=chromium,firefox,webkit`, as CI runs it. `pnpm verify` runs Chromium only and is green.

## Need

`e2e/examples/history.spec.ts`, "a drag, a connection and a deletion are taken back and brought back with the keyboard", fails in WebKit. Its device in Playwright has the user agent of a Mac on every system, so the flow listens to `Meta`. `ControlOrMeta` is `Control` on Windows and Linux. The plugin is right and the test is wrong. My WP-401 brought it into `main`, and the file is outside the paths of WP-402.

## Smallest change that would work

Ask the page which key it is, as `e2e/examples/clipboard.spec.ts` does with `mod()`, and use it in the two presses of that test that name `ControlOrMeta`. `Control+y` stays, it is bound on every platform.

The third use, in the text field, is for the browser itself and stays.

## Alternatives considered

A Windows or Linux user agent for WebKit in `tools/build/playwright.base.ts` would repair both at once, and would change what the other suites test.

## Meanwhile

The spec of the clipboard has the same helper and passes in all three browsers.

## Outcome

The test asks the page which key it is. Applied on the branch of WP-402.

Done, checked in the review of WP-310: see `e2e/examples/history.spec.ts`.
