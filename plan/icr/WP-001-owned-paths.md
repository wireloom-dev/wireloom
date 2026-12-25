# WP-001: the brief asks for files outside the paths it lists

Status: done
Requested by: integrator on 2026-12-23
Blocks: the ownership check, and with it a green `pnpm verify` on the branch

## Need

The deliverables and acceptance criteria of WP-001 need files that its path list leaves out, so `node tools/plan/check-ownership.mjs WP-001` reports 64 files. The integrator allowance covers shared paths and root files, not these. The branch has not changed its own path list: whether these edits stand is for the lead to decide.

| Paths | Files | Asked for by |
|---|---|---|
| `packages/core/{background,controls,minimap,node-resizer,node-toolbar,edge-toolbar,testing}/**`, `packages/primitives/{testing,webmcp}/**` | 30 | A stub and a barrel in every directory of waves 2 to 4; the goldens of all entry points |
| `packages/kernel/src/lib/{keys,minimap,toolbars}/**` | 12 | The same, for the kernel directories of WP-107, 203, 205 and 206 |
| `apps/examples/**`, `apps/ssr-fixture/**`, `e2e/parity/empty.spec.ts`, `e2e/ssr/**` | 7 | The empty canvases render, server-render and hydrate with zero console output |
| `packages/kernel/src/lib/changes/**` | 8 | The task of the lead: a field-level inverse, and the order of `setNodes` (WP-022 is merged) |
| `packages/kernel/src/lib/interaction/drag/drag.ts`, `packages/kernel/src/lib/tools/tools.ts` | 2 | `DragModifier` moved to the session protocol; the tool vocabulary as types |
| `packages/core/styles/*.css` | 3 | A custom element is inline, so `<wire-loom>` needs the root rules upstream writes on its element |
| `packages/{core,primitives}/tsconfig.lib.json` | 2 | `testing-internal/` must not be in the built package |

Three of these belong to other people's work: `changes/` (WP-022) and the stylesheets (WP-002) are merged, `drag.ts` is the stub WP-026 replaces.

## Smallest change that would work

Add the paths above to `paths` of WP-001 in `plan/manifest/`, then `node tools/plan/render.mjs`. `validate.mjs` accepts the overlap, because WP-001 is an ancestor of the packages that own them later.

## Alternatives considered

- Leave these files out. Then the acceptance criteria on entry points, server rendering and stubs cannot be met.
- Hand the 64 files over in a branch of their own. The contracts do not compile without them.

## Meanwhile

The work is complete. The stages of `pnpm verify` that come after the ownership check were run one by one; the results are in the report.

## Outcome

Accepted 2026-12-23: the paths are in the manifest. The deliverables asked for every one of these files.
Not listed: `changes/` and the stylesheets. Those were single edits after WP-022 and WP-002 were merged, accepted here.

Done, checked in the review of WP-310: see `plan/manifest/wave-0-foundation.mjs`.
