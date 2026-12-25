# WP-160: the words of `FitViewController` say when a fit is done

Status: done
Requested by: agent-160 on 2026-12-23
Blocks: nothing, nice to have

## Need

The contract says a fit is done "at once when all sizes are known". It is, and the nodes are looked at once more after the next render, because `nodes.set(layout); flow.fitView()` reaches the flow only with that render. So the promise settles after the next render at the earliest, and a fit without nodes answers `false` only then. The contract does not say what the server answers either. Somebody who writes another implementation, or a test, would not know.

## Smallest change that would work

`packages/primitives/src/lib/contracts/fit-view-controller.ts`, documentation only:

```diff
- * - **Updates.** At once when all sizes are known, otherwise right after the measurement.
- * - **Server.** The first fit is computed when the size of the container and of the nodes is known.
+ * - **Updates.** At once when all sizes are known, otherwise right after the measurement. A fit is done
+ *   again after the next render when that has brought other nodes, so an application can write its nodes and
+ *   ask for a fit in one handler. The promise settles after that render.
+ * - **Server.** The first fit is part of the first viewport of `ViewportState` when the size of the container
+ *   and of the nodes is known. `fitView()` answers `false`.
```

## Alternatives considered

Do nothing: the class documentation of `DefaultFitViewController` says it.

## Meanwhile

Nothing waits. The diff was not applied locally; it changes comments only.

## Outcome

Accepted 2026-12-23, as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/contracts/fit-view-controller.ts`.
