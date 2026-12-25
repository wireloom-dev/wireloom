# WP-140: the ratchet test wants more than 50 pending upstream tests

Status: done
Requested by: agent-140 on 2026-12-23
Blocks: the gate `end to end` of this branch

## Need

`ratchet.spec.ts › every entry names one test of the vendored suite` checks that it has read the list of Playwright at all, by asking for more than 50 pending tests. `e2e/parity/passing/WP-140.txt` moves 25 tests to the required ones, and 31 are left in Chromium. The number only goes down from here, so every later package would meet the same.

## Smallest change that would work

Tried on this branch: `pnpm e2e` passes with it. The comparison in the next line, which is the point of the test, stays.

```diff
diff --git a/e2e/parity/ratchet/ratchet.spec.ts b/e2e/parity/ratchet/ratchet.spec.ts
index ce85801..bdde129 100644
--- a/e2e/parity/ratchet/ratchet.spec.ts
+++ b/e2e/parity/ratchet/ratchet.spec.ts
@@ -107,7 +107,7 @@ test.describe('the lists', () => {
     for (const { path, project } of suites.flatMap((suite) => testsOf(suite, []))) {
       titles.set(project, [...(titles.get(project) ?? []), path]);
     }
-    expect(titles.get('pending-chromium')?.length).toBeGreaterThan(50);
+    expect(titles.get('pending-chromium')?.length).toBeGreaterThan(0);
     expect((titles.get('required-chromium') ?? []).sort()).toEqual(readPassing(join(root, 'e2e/parity/passing')));
   });
 });
```

When the last pending test passes, the line has to go.

## Alternatives considered

- Listing fewer tests: the protocol asks for every one that passes.

## Meanwhile

This one test fails on this branch.

## Outcome

Accepted 2026-12-23, with the listed and the pending tests counted together: their number is the one of the vendored suite, so the check keeps its strength and never has to be lowered.

Done, checked in the review of WP-310: see `e2e/parity/ratchet/ratchet.spec.ts`.
