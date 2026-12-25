# WP-301: the server asks for a frame when an edge comes before its nodes

Status: done
Requested by: agent-301 on 2026-12-24
Blocks: US-301-05 (nothing is scheduled) for flows written as directives

## Need

The architecture promises that nothing is scheduled during a server render. In a flow whose edge layer comes before
its nodes in the template, which is the usual order, `EdgeProblems.suspect()` asks the clock for a frame. The
`ServerClock` never gives it one, so nothing happens and nothing leaks: this is a broken promise and not a fault
somebody sees.

## Smallest change that would work

`packages/primitives/src/lib/state/edges/edge-problems.ts`:

```ts
private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

suspect(id: string): void {
  if (!this.browser) return;
```

Tried and reverted: no page of the fixture and no example asks the clock on the server any more, and the tests of the
primitives pass.

## Alternatives considered

Say in `docs/architecture/overview.md` that asking the `ServerClock` is allowed because it never ticks. Then the guard
of the suite can stop recording `frame()`, and with it the check that nothing is scheduled is gone.

## Meanwhile

`e2e/ssr/known-findings.ts` has the call for each page that makes it.

## Outcome

Accepted 2026-12-24, as proposed, with `onServer()` of `utils/is-browser.ts`. The suite now checks every example for it too.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/state/edges/edge-problems.ts`.
