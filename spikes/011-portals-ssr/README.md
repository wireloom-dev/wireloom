# Spike 011: hydration-safe portals

A prototype of `*wlPortal`, the `PortalRegistry` and its outlets (`src/portals.ts`) inside a small flow with custom node and edge components (`src/flow.ts`, `src/demo.ts`). The result and the behaviour notes (ordering, late registration, destruction, 1k labels) are in [the proposed ADR](../../docs/adr/proposed/WP-011-portals.md).

```sh
sh run.sh                  # build with SSR, unit tests, hydration matrix, type check (from this directory)
sh run.sh --optimization   # the same against a production build
E2E_BROWSERS=chromium,firefox,webkit SPIKE_PORT=4312 sh run.sh
```

The spike has its own `angular.json` because the shared `spike` project has no server entry. `?mode=` selects the case: `full`, `defer`, `skip`, `many&n=1000`, and the two hazards `client-extra` and `inner-defer`.
