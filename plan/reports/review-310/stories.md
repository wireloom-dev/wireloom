# WP-310 review: stories of waves 0 to 4

57 work packages, 407 stories, 1450 criteria. Read from the reports and the test files on `1c5f386`; nothing was run.

- Every story has at least one row in the report of its work package.
- Named tests: one is gone and not replaced under that name (below). Other misses of an automatic search were report
  shorthand, templated titles or section names.
- 37 stories have one row for several criteria, so their criteria have no evidence of their own (last section).
- "Fine" was not checked by reading each test.

## Not met or not proven today

Report line in `plan/reports/`.

| Story | Where | What is missing |
|---|---|---|
| US-000-01 | `WP-000.md:13` | Linux never run, CI never run (no remote). |
| US-000-04 | `WP-000.md:26` | No test imports `dist/kernel`; argued from module settings. |
| US-013-01 | `WP-013.md:18` | Not met. Spike; its request was declined, Linux not run. The server suite of WP-301 replaces it, the report does not say so. |
| US-015-02 | `WP-015.md:60` | Not met: no physical device measured. |
| US-015-03 | `WP-015.md:62` | Differences on real devices not measured. |
| US-017-04 | `WP-017.md:35` | Token counts are a lower bound (request declined). |
| US-026-05 | `WP-026.md:31` | Not comparable with the installed upstream 1.0.1. |
| US-101-06 | `WP-101.md:37` | A `[(nodes)]` binding reaches the state only in change detection (ADR-0021). |
| US-102-05 | `WP-102.md:32` | An edge that breaks again in the same way is not reported again. |
| US-103-02 | `WP-103.md:23` | Wheel deltas of real Firefox, WebKit and trackpads not tested. |
| US-105-03 | `WP-105.md:23` | Named test "takes the size of the container from the inputs of the flow" does not exist. Nearest: `default-flow-measurer.spec.ts:417`, which asserts that the inputs are left to the viewport. |
| US-110-09 | `WP-110.md:46` | Templates of the component that binds `[(nodes)]` re-run for every node (ADR-0028). |
| US-111-04 | `WP-111.md:29` | A press on an input drags its node, against the criterion (upstream, ADR-0025 point 7). |
| US-111-09 | `WP-111.md:47` | No stop event after a cancel or a removal, against the criterion; as upstream, the story was not changed. |
| US-120-09 | `WP-120.md:36` | Registration by a route and by a flow has no test of its own. |
| US-121-03 | `WP-121.md:25` | Portals inside a real custom node not tried. |
| US-150-07 | `WP-150.md:43` | Select, text area and editable elements not tested. |
| US-150-08 | `WP-150.md:45` | Parent extent with the arrow keys not tested. |
| US-150-11 | `WP-150.md:58` | No test with a route. |
| US-180-03 | `WP-180.md:26` | Text and address of the attribution wait for decision D2 (`plan/OPEN-DECISIONS.md:8`). |
| US-190-04 | `WP-190.md:29` | `NodesState.ids()` keeps the order of arrival after a reorder. |
| US-190-10 | `WP-190.md:49` | No earlier number to compare with. |
| US-195-01 | `WP-195.md:16` | No test for a route. |
| US-195-12 | `WP-195.md:55` | The golden of the tool catalogue is `catalogue.snap.txt`, not in `api/`. |
| US-201-02 | `WP-201.md:21` | Pattern ids can collide between a numbered flow and a background id (`WP-201.md:63`). |
| US-203-06 | `WP-203.md:37` | "Nothing scheduled on the server" has no test. |

26 stories.

## Closed since, but the report still says otherwise

The gap named in the report was closed by a later package or an applied request. The report does not say where the
evidence is now, so the sign-off cannot cite it as it stands.

US-002-05, US-022-05, US-024-05, US-100-01, US-100-03, US-100-10, US-100-11, US-101-08, US-102-06, US-102-07,
US-103-14, US-104-02, US-104-09, US-104-10, US-106-01, US-106-03, US-106-05, US-125-01, US-125-03, US-125-06,
US-130-03, US-130-05, US-130-10, US-140-10, US-150-03, US-160-04, US-160-05, US-170-02, US-170-04, US-190-01,
US-196-06, US-196-07, US-202-03, US-205-01, US-205-02, US-205-03, US-207-02, US-207-06.

38 stories. This rests on the applied requests, the ratchet lists and the later packages; the tests were not matched
criterion by criterion. Weakest: US-125-06 (no report names a test for the step with both nodes hidden) and US-202-03
(whether `e2e/a11y/scan.spec.ts` sees a page with controls).

`WP-001.md:27` cites `stubs.spec.ts` files, which were deleted by design when the stubs were replaced.

## One row for several criteria

US-000-05, US-000-06, US-000-07, US-000-10, US-002-03, US-104-08, US-104-13, US-110-04, US-110-06, US-110-11,
US-120-03, US-120-04, US-120-05, US-120-06, US-120-07, US-120-08, US-120-09, US-120-10, US-120-11, US-120-12,
US-130-09, US-130-11, US-131-03, US-140-02, US-140-03, US-140-04, US-140-05, US-140-06, US-140-07, US-140-08,
US-140-09, US-140-11, US-140-12, US-140-13, US-170-08, US-190-03, US-190-11.

## Counts

407 stories: 26 with an open gap, 38 with a stale report, 343 with rows that say met. 37 of all stories are also in the
list of single rows.
