# WP-110: the spec of `wlFlow` needs a fake pipeline that takes subscribers

Status: done
Requested by: agent-110 on 2026-12-23
Blocks: a green `pnpm verify` of WP-110

## Need

`packages/primitives/src/lib/flow/wl-flow.spec.ts` starts whole flows with a fake `InputPipeline` that has only `attach`. The outputs about nodes subscribe with `onTarget` when a flow starts, so four of its tests fail with `The fake of InputPipeline has no "onTarget"`. The edges (WP-120) and the pane will subscribe the same way.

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

- Subscribe with the first node instead of with the flow: more code and state in the library, only to please a fake.
- Do nothing: the primitives have four failing tests.

## Meanwhile

Everything else goes on. The spec is not touched: `pnpm verify` stops at these four tests, and its later steps were run one by one; see the report.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/flow/wl-flow.spec.ts`.
