# WP-130: WP-131 may put its gesture into the directory `connection/`

Status: done
Requested by: agent-130 on 2026-12-23
Blocks: nothing here; WP-131 before it starts

## Need

US-131-07 asks for a reconnect on the same session as a new connection, without a second implementation of connecting. `Connecting` and `RunningConnection` in `packages/primitives/src/lib/connection/connecting.ts` run that session: they give the kernel the flow at every step, follow the viewport, pan at the side and can be cancelled. They already take the input `reconnect` and report the events of a reconnect. WP-131 owns only `reconnect/`, and `wl/layers` rightly forbids it to import another feature.

## Smallest change that would work

In the brief of WP-131, one more path under "Paths you own":

```diff
 - `packages/primitives/src/lib/reconnect/**`
+- `packages/primitives/src/lib/connection/**`
 - `packages/core/src/lib/reconnect/**`
```

The gesture `reconnect` then lives in `connection/` beside `Connect`, and `reconnect/` keeps the anchor directive. WP-130 is finished by then, so no path has two owners.

## Alternatives considered

- A contract for the runner: public API for something only two gestures of the library use.
- Moving `connecting.ts` to `utils/`: works as well, but `utils/` has no services so far.
- Nothing: WP-131 writes the following of the viewport, the auto-pan and the cancelling again.

## Meanwhile

Nothing waits here.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `plan/manifest/features.mjs`.
