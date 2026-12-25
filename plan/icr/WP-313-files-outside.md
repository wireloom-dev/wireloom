# WP-313: six files outside of my paths, on a side branch

Status: done
Requested by: agent-313 on 2026-12-24
Blocks: the documentation tests, the accessibility suite and `pnpm test:styles` on `wp/313-stabilise-a11y` alone

## Need

The guide shows two samples, the styles changed, and two deviations show up in the conformance suite, and the kit now says a connection. The files for that
belong to other packages, so they are not on `wp/313-stabilise-a11y`. They are the only change of the one commit that
`wp/313-outside-paths` has more, and the gates of the report ran there.

## Smallest change that would work

Take the commit of `wp/313-outside-paths` together with the branch.

| File | Owner | Why |
|---|---|---|
| `apps/docs/src/samples/accessible-editor.ts`, `accessible-headless-flow.ts` | WP-320 | the guide shows them, and `e2e/a11y` drives them |
| `tools/styles/check-drift.mjs` | WP-002 | the colours, the focus outline and the contrast block that differ from upstream, each by name |
| `tools/styles/theming-guide.mjs` | WP-002 | the block for `prefers-contrast` is described once, and its values are not taken for the defaults |
| `e2e/conformance/known.ts` | WP-304, WP-310 | the rows 68 and 72 of ADR-0033 |
| `packages/plugins/ports/ports.spec.ts` | WP-410 | one expectation: the last text is now "Connected int to num", and the empty refusal still says nothing |

## Alternatives considered

Keeping the samples in the fixture of `e2e/a11y`: `:::sample` reads `apps/docs/src/samples` only, and a copy in the guide
would not be tested.

## Meanwhile

Nothing waits. The work is finished and checked on the side branch.

## Outcome

The commit was taken together with the branch.
