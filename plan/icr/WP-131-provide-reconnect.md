# WP-131: `provideReconnect()` has nothing to provide

Status: done
Requested by: agent-131 on 2026-12-23
Blocks: nothing, nice to have

## Need

The gesture `reconnect` is provided by `provideConnection()`, beside `connect`. `provideReconnect()` returns an empty list and is only called by the scope.

## Smallest change that would work

`packages/primitives/src/lib/scope/feature-providers.ts`, and delete `packages/primitives/src/lib/reconnect/provide.ts`:

```diff
-import { provideReconnect } from '../reconnect/provide';
...
-    provideReconnect(),
```

Tried here: type check and lint pass. Reverted.

## Alternatives considered

Nothing: a few bytes and a function that misleads.

## Meanwhile

The function stays, and its comment says where the gesture is.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/scope/feature-providers.ts`.
