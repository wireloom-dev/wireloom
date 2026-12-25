# WP-322 · Release 1.0: preparation

Branch: `wp/322-release` · Agent: integrator · Written: 2026-12-24

This is not the completion report. Nothing was published, pushed, registered or started. `plan/reports/WP-322.md` is
written after the release; `tools/plan/board.mjs` reads only that exact file name.

## What exists now

- `node tools/build/rehearse.mjs`: the release rehearsed without publishing (below).
- `node tools/build/check-tarballs.mjs`: the check of the tarballs, a step of `pnpm verify`.
- `.github/workflows/release.yml`, started only by a person, and `RELEASING.md`, what the owner sets up.
- `docs/guides/versioning.md`: the semver and deprecation policy, in the site under Production.
- `tools/build/release.mjs` with `release.test.mjs` (a step of `pnpm verify`): version check, dist-tag, notes, the
  check that the GitHub environment has a required reviewer.
- Changesets: a `major` one for the three layers (1.0.0), the four of the stubs removed, texts that spoke of work
  packages or of behaviour nobody had seen released rewritten.

## Versions

All `@wireloom/*` packages are one fixed group, the extensions included: one number for everything, also for the
private ones, which are versioned and never published. `privatePackages.version` was `false`, and with that
`changeset version` refused the repository ("mixed changeset"): no release could have been versioned. Applications,
end to end projects and the oracle are now ignored. Tried on a copy of the manifests: 1.0.0; `pre enter rc` gives
1.0.0-rc.0 and `pre exit` then 1.0.0; `pnpm install --lockfile-only --offline` updates the lockfile.

## The rehearsal

It packs the 11 packages, checks them, writes a new application with the `ng-new` schematic of the CLI, installs it,
runs `ng add @wireloom/core --starter=data-driven`, builds for production and development, renders on the server,
marks the elements before the scripts run, hydrates in Chromium, drags a node, then installs the extensions and
resolves every entry point (types with `skipLibCheck: false`, esbuild, Node for the kernel). `@wireloom/*` comes
from a registry on 127.0.0.1; npm's log of the run is searched for a name of ours asked for elsewhere.

Found:

1. **The declarations of `@wireloom/core` are broken** for five built-in edge components:
   `plan/icr/WP-322-edge-line-types.md`, open. Until it is applied the rehearsal fails, and so would the release
   workflow. Production and development builds render and hydrate regardless.
2. The starter flow of `ng add` has no edge in the HTML of the server: its nodes declare no size and no handles. The
   edge appears in the browser. React Flow does the same; a developer who tries server rendering first will notice.

Runs (2026-12-24, packages built from this branch):

| Angular | Sources | Result |
|---|---|---|
| 22.3.4, the newest and the one of the repository | as committed | renders and hydrates; fails on the declarations (1) |
| 22.3.4 | with the diff of the ICR, reverted afterwards | passed: 45 entry points, 4 stylesheets |
| 22.2.0, the lowest of the range | with the diff of the ICR | passed: 45 entry points, 4 stylesheets |

On the packages as committed the run stopped at the type check, before the search of npm's log; both passing runs
include that search.

## The tarballs

No file or import of xyflow or d3 (also compared by content with the installed ones), no dependency on them, no
test, no path of this computer, `LICENSE` and `NOTICE` as in the repository, every export, type and relative import
resolves, every bare import is declared. The packages had no README; the packing step writes a short one. `repository`
is filled in by the workflow.

## Licence (D2, open: the owner confirms)

In place by the default: MIT, `NOTICE` with xyflow and d3 in every tarball, attribution link with
`proOptions.hideAttribution`. To confirm:

1. MIT for this project.
2. The copyright line `Copyright (c) 2026 Wireloom contributors` (or a legal name).
3. The attribution link to xyflow stays on by default.
4. `NOTICE`: the d3 entry now lists all adapted code in the kernel (ADR-0024 and the file headers: zoom
   interpolation, view space, extent constraint, wheel, double click and tap, fingers). It says 2010-2021; the
   licence files of the installed d3 packages say 2010-2026.

## Angular range (D8, open)

Proposed: keep `>=22.2.0 <23.0.0`, which is what the manifests say. The exact peers between Wireloom packages mean an
application updates them together.

## Extension packages and `private`

No flag was changed.

| Package | Finished by the plan | Note |
|---|---|---|
| layout, routing, compute, devtools, elements | yes | can be published |
| collab | built, one thing first | the brief: run once with a real provider and `y-protocols` awareness |
| plugins | no | `a2ui` is empty until WP-419 |
| renderers | no | `webgl` until WP-422 |
| schematics | stays private | it is built into `core` |

D6 (open) says extensions follow 1.0; publishing only the three layers needs no change. The ready-made bundle of the
custom element (`plan/icr/WP-414-ready-made-bundle.md`): recommended not for 1.0, `elements` is private.

## Upstream drift: pin 510a0c407862 (React Flow 13.0.3) against `@xyflow/react@13.1.0` (fc211d90dcdf)

247 files; 18 API additions, no removals; stylesheets: `check-drift.mjs` reports 0, the one new rule is below.
Nothing was ported and the pin did not move. "Seen" means found in our code by reading, not proven by a test.

| Upstream change | Verdict | Reason |
|---|---|---|
| The two keys `node.a11yDescription.default` / `keyboardDisabled` swap their texts | **port before 1.0** | rendered text is the same, but an application overrides by key; after 1.0 this is a major |
| A handle with `isConnectableEnd` false stays clickable as the start of a click connection; a drag back to its handle starts none | port | seen: `handle-flags.ts` has the old rule. Against it, `WP-310-click-connect-at-once` |
| Stuck modifier keys are released | port | seen: no handling in input or keyboard |
| Attribution text cannot be selected (`user-select: none`) | port | seen: missing in our stylesheets; one rule |
| No auto-pan once a dragged node is at its extent, or deleted | port after a test | not checked |
| Six fixes of key combinations | check with the new `keyboard.spec.ts` | own keymap, not checked |
| `expandParent` child resized to 0 moves | check | not checked |
| Safari scrolls the page when every wheel option is off | accepted gap | one browser, rare setting; not checked |
| Selection and click in a shadow root | accepted gap | seen: we use `composedPath()`; no test in a shadow root |
| `useEdgesData` | nothing to do | `injectEdgesData` exists |
| `MiniMap` `width` / `height` | nothing to do | inputs exist |
| `MiniMap` `style` sizes as strings | accepted gap | our size is the two inputs |
| Negative `offset` of `Background`; intersections of nodes without a size; `useNodesData()` without an id; viewport handlers after destroy | nothing to do | seen in our code |
| Vue only: pane click connection, `useEdgesData` details, `getNodesBounds` | accepted gap | React Flow is the reference; `getNodesBounds` exists in the kernel |
| 13 new helpers exported by `@xyflow/system` | accepted gap | internals of upstream |
| 12 new Playwright specs, `generic-tests` examples; upstream drops Cypress | take over with the pin | they cover the fixes above |

## Stories

| Story | Result | Evidence or what is missing |
|---|---|---|
| US-322-01 | partly | lock step, workflow, notes and tests done; the dry run of the workflow on a release candidate has not run |
| US-322-02 | met in the files | `release.test.mjs`: manual start only, publish job behind `npm-release`; the environment does not exist yet |
| US-322-03 | done by the default of D2 | D2 to be confirmed |
| US-322-04 | met | `check-tarballs.mjs`, `release.test.mjs` |
| US-322-05 | partly | report above; gaps to be decided, the list is repeated at the release |
| US-322-06 | met with the ICR | the table above; CI does not run the 22.2.0 rehearsal |
| US-322-07 | met | `docs/guides/versioning.md` |
| US-322-08 | not met | nothing is published; the rehearsal stands in and needs the ICR; WP-310 to 313 are not on `main` |

## Gates

On `d5fe672` and `b5c2d12`; after them only the page moved to the root (`test:release` and `format:check` run again): `test:release` (12 tests),
`check:tarballs`, `check:upstream`, `format:check`, `lint` (after `examples:generate` and the content of the site),
`plan:validate`, `plan:render --check`, `plan:test`, the content test of the site: all passed. Not run: `pnpm verify`,
no library source changed; the docs site build and its end to end tests with the new page.

**Ownership check fails for two files** against `land/batch-7`: `docs/guides/versioning.md` and
`docs/guides/nav.json`, paths of WP-320 (done). The policy has to be a page of the documentation; the integrator
accepts them or moves the page. Against `main` it also lists what `land/batch-7` has and `main` has not.

## Also

- A first run of the rehearsal got a `/c/...` path it could not read and wrote its application to `C:\c\...`. A
  safety check refused its removal: a person deletes `C:\c`.
- The releasing page is `RELEASING.md` at the root.
- WP-310 is still at work and owns some of the changesets whose text was changed; expect small conflicts.
