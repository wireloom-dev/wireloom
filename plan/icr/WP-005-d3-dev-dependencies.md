# WP-005: declare the d3 packages the oracle reads as dev dependencies of `tools/oracle`

Status: done
Requested by: agent-005 on 2026-12-23
Blocks: nothing, nice to have

## Need

US-005-02 asks for d3's zoom interpolation and constraint. `tools/oracle` declares neither `d3-interpolate` nor `d3-zoom`, and agents add no dependencies, so it cannot import them by name.

## Smallest change that would work

`tools/oracle/package.json` `devDependencies`, plus the lockfile: the versions already locked: `"d3-interpolate": "3.0.2"`, `"d3-zoom": "3.0.1"`, `"@types/d3-interpolate": "3.0.4"`, `"@types/d3-zoom": "3.0.9"`. No new package enters the workspace: all come with `@xyflow/system`.

## Alternatives considered

Do nothing: the current code works, but the d3 types in `tools/oracle/src/upstream/viewport.ts` are written by hand.

## Meanwhile

`tools/oracle/src/upstream/load.ts` resolves both packages from the installed `@xyflow/system`, so tests get exactly the copy upstream runs with.

## Outcome

Accepted 2026-12-23: the four packages are dev dependencies of tools/oracle. Importing them by name in load.ts is optional cleanup.

Done, checked in the review of WP-310: see `tools/oracle/package.json`.
