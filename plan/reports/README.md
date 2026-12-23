# Completion reports

One file per finished work package, named `WP-xxx.md`. **A work package is done when its report is on `main`.** `tools/plan/board.mjs` reads nothing else to decide what is finished and what is unblocked.

Write the report last, on your work package branch. Be factual: someone who was not there must be able to trust it without re-running everything. If something is not done or not verified, say so here; a gap that is written down is manageable, a hidden one is not.

## Template

```markdown
# WP-xxx · <title>

Branch: `wp/xxx-<slug>` · Agent: <name> · Finished: <YYYY-MM-DD>

## What was built
<Three to six sentences. What exists now that did not before.>

## Stories
| Story | Criterion | Result | Evidence |
|---|---|---|---|
| US-xxx-01 | <the criterion, shortened> | met / not met / partly | test name, upstream test title, command output or file |

One row per acceptance criterion of every story of this work package. A criterion that is not met stays in the table.

## Acceptance criteria
| Criterion (from the brief) | Result | Evidence |
|---|---|---|
| ... | met / not met / partly | test name, command output, file |

## Definition of Done
- verify: <command and result>
- ownership check: <result>
- coverage of owned directories: <numbers>
- API golden changes: <none, or what and why>

## Upstream parity
Passing and listed in `e2e/parity/passing/WP-xxx.txt`: <count>
Pending on another work package: <test title -> WP-yyy>

## Interface change requests
<File names and their outcome, or "none".>

## Deviations and known gaps
<Anything that differs from the brief or from upstream behaviour, and why.>

## Notes for whoever builds on this
<Non-obvious decisions, traps, things that look wrong but are intentional.>
```
