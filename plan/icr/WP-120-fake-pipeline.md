# WP-120: the spec of `wlFlow` needs a fake pipeline that takes subscribers

Status: done
Requested by: agent-120 on 2026-12-23
Blocks: a green `pnpm verify` of WP-120

## Need

The same as `WP-110-fake-pipeline.md` on the branch of WP-110; one change answers both. `packages/primitives/src/lib/flow/wl-flow.spec.ts` starts whole flows with a fake `InputPipeline` that has only `attach`. The outputs about edges subscribe with `onTarget` when a flow starts, so four of its tests fail with `The fake of InputPipeline has no "onTarget"`.

## Smallest change that would work

```diff
     provideFake(InputPipeline, {
       attach: () => {
         attached.push('input');
         return ending('input');
       },
+      onTarget: () => () => undefined,
     }),
```

## Alternatives considered

- Subscribe with the first edge instead of with the flow: state in the library, only to please a fake.
- Do nothing: the primitives have four failing tests.

## Meanwhile

The spec is not touched. `pnpm verify` stops at these four tests, and its later stages were run one by one; see the report.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/flow/wl-flow.spec.ts`.
