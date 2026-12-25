# WP-205: a property test of the spatial service times out on a busy machine

Status: done
Requested by: agent-205 on 2026-12-23
Blocks: nothing; `pnpm verify` needed its test stage run again

## Need
`packages/primitives/src/lib/spatial/linear-reference.spec.ts` › "answers like a scan after any writes" took 6.1 s and
6.4 s with coverage while other agents ran, over the default timeout of 5 s. It passed alone, and in a third full run.
This branch touches nothing it imports from the primitives.

## Smallest change that would work
A timeout on that test, e.g. `it('answers like a scan after any writes', { timeout: 30_000 }, ...)`. Not tried.

## Alternatives considered
Fewer runs of the property weakens the test.

## Meanwhile
The stage was run again.

## Outcome

Accepted 2026-12-23 as proposed. The number of runs stays.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/spatial/linear-reference.spec.ts`.
