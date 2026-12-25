# WP-322: the declarations of `@wireloom/core` name a type that is not there

Status: done
Requested by: integrator (WP-322) on 2026-12-24
Blocks: US-322-08 and the release. `node tools/build/rehearse.mjs` fails until it is applied.

## Need

The five built-in edge components declare `protected readonly line` without a type. ng-packagr writes the inferred
type as `public_api_d_exports.EdgePathResult`, a namespace that `wireloom-core.d.ts` does not have. An application
with `skipLibCheck: false` does not compile (TS2694, five times); with `skipLibCheck: true`, the default of
`ng new`, the type is silently `any`. Found by type checking every entry point of the packed packages in a fresh
application. Nothing in the repository sees it, because the workspace compiles the sources.

## Smallest change that would work

In `packages/core/src/lib/edges/` `bezier-edge.ts`, `simple-bezier-edge.ts`, `smooth-step-edge.ts`, `step-edge.ts`
and `straight-edge.ts`, the same three lines:

```diff
-import { Component, ViewEncapsulation } from '@angular/core';
+import { Component, ViewEncapsulation, type Signal } from '@angular/core';
+import type { EdgePathResult } from '@wireloom/kernel';
 ...
-  protected readonly line = drawEdge(this, 'default');
+  protected readonly line: Signal<EdgePathResult> = drawEdge(this, 'default');
```

(each with its own path name). No public API changes.

## Alternatives considered

Leaving `skipLibCheck: false` out of the rehearsal: it would hide the fault from us and not from users.

## Meanwhile

Everything else is done. With the diff applied for a trial in the worktree of WP-322 and reverted again, see
`plan/reports/WP-322-preparation.md`.

## Outcome

Applied as proposed. The rehearsal of the release checks it.
