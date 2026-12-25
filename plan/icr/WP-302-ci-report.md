# WP-302: a CI job that reports the benchmark

Status: done
Requested by: agent-302 on 2026-12-23
Blocks: US-302-04, second criterion ("CI reports the benchmark results against the budgets without blocking")

## Need

`pnpm verify` runs the tests of the harness (`e2e/bench`, about 40 s), which prove that every scenario does what it says. It does not measure. A job of its own has to do that and show the Markdown report on the page of the run.

## Smallest change that would work

`.github/workflows/ci.yml`, the same shape as the job `agents`:

```diff
@@ -43,3 +43,19 @@ jobs:
       - run: pnpm exec playwright install --with-deps chromium
       - run: pnpm build
       - run: pnpm e2e:agents
+
+  bench:
+    # The budgets are provisional: reported, not blocking, until WP-312.
+    runs-on: ubuntu-latest
+    continue-on-error: true
+    steps:
+      - uses: actions/checkout@v4
+      - uses: pnpm/action-setup@v4
+      - uses: actions/setup-node@v4
+        with:
+          node-version-file: .node-version
+          cache: pnpm
+      - run: pnpm install --frozen-lockfile
+      - run: pnpm exec playwright install --with-deps chromium
+      - run: node e2e/bench/run.mjs --sizes 100,1000,5000 --rounds 3
+      - run: cat dist/bench-results/*.md >> "$GITHUB_STEP_SUMMARY"
```

It builds what it needs itself. I expect 10 to 20 minutes on a hosted runner; that is a guess from the times on this machine.

Tried here: the file passes prettier, and the last two commands work (with one round at 100 nodes). The job itself has not run on GitHub.

WP-312 makes it blocking: remove `continue-on-error`, add `--strict`.

## Alternatives considered

- A step of `pnpm verify`: it would run next to the other gates and in every worktree, which makes the numbers useless and verify slower.
- Keep the last report in a cache to compare with: hosted runners are different machines from run to run, so the comparison would say nothing. The ratios to React Flow are what CI can tell.
- Do nothing: the budgets are only seen by whoever runs `node e2e/bench/run.mjs`.

## Meanwhile

The runner, the budgets and the report work locally.

## Outcome

Accepted 2026-12-23 as proposed. The job has not run yet: there is no hosted repository.

Done, checked in the review of WP-310: see `.github/workflows/ci.yml`.
