# WP-418: two worktrees can get the same test port

Status: done
Requested by: agent-418 on 2026-12-24
Blocks: nothing, the suite ran once the port was free

## Need

`port(base)` in `tools/build/playwright.base.ts` gives `base + 10000 + place * 10`, and the bases go from 4200 to 4291. So the documentation suite of one work package (4291) has the port of the server rendering suite (4201) of the one nine numbers later. Seen on 2026-12-24: `verify` in WP-409 served the documentation on 18381 while WP-418 started `e2e/ssr`, which stopped with "http://localhost:18381 is already used".

No suite tested the wrong server, because `reuseExistingServer` is `false`.

## Smallest change that would work

`apps/docs/src/e2e/playwright.config.ts`: `port(4290)` and `port(4291)` become two numbers below 4210 that no suite uses, for example `4202` and `4207`. All bases are then within one step of ten; 4211 and 4212 of `e2e/agents` need the same, or the step becomes 20.

## Alternatives considered

Do nothing: a suite fails now and then when two agents run theirs at the same time, and says why.

## Meanwhile

I waited for the port and ran the suite again.

## Outcome

Done: the ports of a worktree are twenty apart, and the documentation uses 4213 and 4214, so the bases of all suites lie within one step.
