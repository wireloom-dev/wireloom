# WP-401: `void` in front of two calls in a spec of the primitives

Status: done
Requested by: agent-401 on 2026-12-24
Blocks: `pnpm lint`, and with it `pnpm verify`, once the branch and the current `main` are together

## Need

`packages/primitives/src/lib/api/extensions.spec.ts`, lines 98 and 101, call `commands.execute('history.undo')` and `commands.execute('history.redo')` without using the result. `@wireloom/plugins/history` declares both in `FlowCommandMap`, and the lint sees the whole workspace as one program. The result is then no longer `unknown` but maybe a promise, and `no-floating-promises` reports it. Neither `main` nor the branch had the error alone.

## Smallest change that would work

```diff
-    commands.execute('history.undo');
+    void commands.execute('history.undo');
-    commands.execute('history.redo');
+    void commands.execute('history.redo');
```

The calls stay synchronous, so the test proves the same.

## Alternatives considered

Leaving the commands out of `FlowCommandMap` would take the types away from applications.

## Meanwhile

The file is not changed. The other gates run on the merged tree.

## Outcome

Accepted 2026-12-24 as proposed, and done on this branch.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/api/extensions.spec.ts`.
