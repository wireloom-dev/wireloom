# WP-304: `clickConnectEnd` before `paneClick`

Status: declined
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

A click on the pane ends a connection that a click on a handle has begun. React Flow tells `clickConnectEnd` first and `paneClick` after it (`Pane`, `onClick`). Here it is the other way round, so a handler of `(paneClick)` sees a connection that still waits for its second click.

Scenario: `connect: a click that is given up on the pane`.

Cause: both listen to `onTarget('pane', 'click')`. `startPaneEvents` runs with the flow, while `ClickConnect` is made with the gestures, on the first press. The first to register is told first.

## Smallest change that would work

I have no diff I would vouch for. Two places it can go:

- `GestureList` makes its gestures before the behaviours start. Then `ClickConnect` registers first, and it costs the start of a flow that nobody touches.
- `startPaneEvents` asks `ClickConnect` to end its connection before it tells `paneClick`. That is an import from one feature into another, so it needs a contract.

## Alternatives considered

- Record it as a deviation. Only a handler that reads the connection in `(paneClick)` can tell, so this is the least important of the requests of WP-304.

## Meanwhile

`click-connect-end-order` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

Declined 2026-12-24: no repair. Only a handler that reads the connection in `(paneClick)` can tell, and both ways to repair it cost more than that: gestures at the start of every flow, or a contract between two features. It is point 23 of [ADR-0030](../../docs/adr/0030-conformance-deviations.md), and `known.ts` refers to that.
