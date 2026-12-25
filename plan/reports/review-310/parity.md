# WP-310 review: parity matrix, ratchet and conformance

Read from the files on branch `review/310` at `1c5f386`. Nothing was built or run.

## Parity matrix (`plan/PARITY.md`)

379 rows: 371 fine, 8 with a problem.

"Fine" means that the public names of the row are in `api/*.api.md` (flow inputs and outputs on `Wireloom`, methods on
`WireloomInstance`, component inputs on their class) and are used in a test, or the row points at a documented
mechanism. The test check is by name, not by reading each test.

| Line | Row | Problem |
|---|---|---|
| 385 | `svelte: Controls: before, after` | **Missing half.** `packages/core/controls/controls.ts` has one `<ng-content />`, after the built-in buttons. Nothing can be put before them. No ADR. |
| 434 | `(new) translate every label and announcement` | **Incomplete.** The names of the flow, the selection box, nodes and edges, and the role descriptions, are not in the message table; `aria-label="xyflow attribution"` is a literal (`packages/core/src/lib/attribution/attribution.ts:18`). `plan/icr/WP-303-names-from-the-message-table.md` is accepted and not applied. |
| 273 | `vue: updateConnection / cancelConnection` | Only `connection.cancel`. Nothing moves a running connection from the program. Deviation without an ADR. |
| 277 | `vue: setState / reset` | No `reset`. "Inputs and `inject(FlowOptions)`" covers setting only. Deviation without an ADR. |
| 155 | `vue: isConnectable as a number or function on a handle` | Replaced by a `canConnect` guard; a limit per handle only with the ports plugin. Deviation without an ADR. |
| 394 | `MiniMapNode: ..., onClick` | Name differs: the context of `wlMiniMapNode` (`MiniMapNodeProps`) has no `onClick`; a click is `(nodeClick)` of `<wl-minimap>`. |
| 389 | `MiniMap: nodeBorderRadius, ...` | `nodeBorderRadius` is in no test by name; the corners are asserted with the default (`packages/core/minimap/minimap.spec.ts:180`). |
| 392 | `vue: MiniMap: maskBorderRadius` | The input is in no test; only the function behind it (`minimap-geometry.spec.ts`, `maskPath`). |

## Ratchet (`e2e/parity/`)

The vendored suite has 90 tests. `e2e/parity/passing/*.txt` lists 83, and every listed title exists.

| Browser | Applicable | Listed | Pending | Skipped by upstream |
|---|---|---|---|---|
| Chromium | 83 | 83 | 0 | 7 (React only 6, Vue only 1) |
| Firefox | 80 | 80 | 0 | 10 (the same, and 3 touch tests) |
| WebKit | 80 | 80 | 0 | 10 |

- Nothing is pending and nothing is unlisted. The counts come from the sources, not from a run.
- Not evidenced by any file: the 50 runs of each spec (US-310-01), and a run of all three browsers on the merged code.
- The parity job is part of `pnpm e2e` and has no `continue-on-error`. No hosted CI has run it.

## Conformance (`e2e/conformance/`)

- `known.ts`: 39 entries, all `deviation`, no `difference`. A difference without an entry is `unclassified` and fails.
- Unclassified differences cannot be read from the files; `plan/reports/WP-304.md` says there were none when it was
  written. Its seeds 1 to 620 did not run again with the last edits of the register.
- Three entries cite only the table in `docs/architecture/public-api.md` (`second-marquee-over-the-same`,
  `pan-to-a-child-that-gets-the-focus`, `the-flow-writes-the-edges`; `known.ts:132-164`). ADR-0030 refers to that table,
  but none of the three has a decision of its own.
