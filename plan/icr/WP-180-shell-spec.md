# WP-180: the shell spec describes the attribution of the stub

Status: done
Requested by: agent-180 on 2026-12-23
Blocks: a green `pnpm verify` on this branch

## Need

`packages/core/src/lib/flow/wireloom.spec.ts`, "composes the parts in the order of upstream", expects an attribution without a position and without content. US-180-03 asks for both: the words of `attributionPosition` as classes, and a link.

## Smallest change that would work

```diff
--- a/packages/core/src/lib/flow/wireloom.spec.ts
+++ b/packages/core/src/lib/flow/wireloom.spec.ts
@@
       '  div',
       'b',
-      'attribution panel',
+      'attribution panel bottom right',
+      '  a',
       'div',
     ]);
```

It has to be merged with this branch, not before it. Tried on the branch and reverted: the result is in the report.

## Alternatives considered

None that keeps the story: the outline of the spec lists every class and every element.

## Meanwhile

Nothing waits. The one test fails on the branch.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/core/src/lib/flow/wireloom.spec.ts`.
