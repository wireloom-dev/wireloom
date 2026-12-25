# WP-180: the parity port of worktree WP-180 is 6000, which browsers refuse

Status: done
Requested by: agent-180 on 2026-12-23
Blocks: the end-to-end step of `pnpm verify` in the worktree of WP-180 only

## Need

`port()` in `tools/build/playwright.base.ts` gives `4200 + 180 * 10 = 6000`. Browsers block that port (X11), so every parity test fails with `net::ERR_UNSAFE_PORT`. In a checkout outside `.worktrees` the port is 4200 and nothing is wrong.

## Smallest change that would work

```diff
--- a/tools/build/playwright.base.ts
+++ b/tools/build/playwright.base.ts
@@
 export function port(base: number): string {
   const workPackage = /[\\/]\.worktrees[\\/]WP-(\d{3})(?=[\\/]|$)/.exec(process.cwd())?.[1];
-  return String(base + Number(workPackage ?? 0) * 10);
+  // Far from the ports browsers refuse to open, such as 6000.
+  return String(workPackage ? base + 10_000 + Number(workPackage) * 10 : base);
 }
```

Tried on the branch and reverted: the result is in the report.

## Alternatives considered

A list of blocked ports: more to maintain. Doing nothing: WP-180 is the only number that lands on a blocked port today, so after this work package nobody else meets it.

## Meanwhile

The end-to-end suites were run with the diff applied.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `tools/build/playwright.base.ts`.
