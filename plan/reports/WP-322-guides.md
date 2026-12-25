# WP-322: the user guides before 1.0

Branch: `wp/322-guides`

## Changed

- `from-react-flow.md`: the table of differences is now a list by topic of what an application can notice, taken from ADR-0030, ADR-0033, ADR-0035 and `public-api.md`. No link to the ADRs: no guide links one.
- `performance.md`: canvas and WebGL edges, pictures of far away nodes, compute kernels. No new numbers, no comparison with React Flow.
- `testing.md`: ids and transitions, sizes, several flows, plugins, the driver, real browsers.
- `accessibility.md`: what canvas edges and `levelOfDetail` change; the move commands need `[commandInput]`.
- `getting-started.md`: `ng add` and `ng generate`; the Angular range is 22.2 up to, not with, 23.
- `from-foblex-flow.md`: said there were no connection waypoints; `wlEditableEdges` has them.

No sample changed. The other guides were read, and their code spans looked up in `api/` and `packages/`; nothing else was found wrong.

## Found outside of these paths (not checked further than said)

- `plan/icr/WP-424-export-of-pictures.md` is accepted. `docs/guides/plugins/renderer-canvas.md` still says an export of the whole diagram lacks the pictures. If the change has landed, the line is out of date; a search of `packages/plugins/export` for its names found nothing.
- The tables in `renderer-canvas.md` "Small nodes as pictures" are from before later changes of WP-424 (its report says "after" was not measured again after a merge).

## Left

- The official measurement has not run: no guide compares with React Flow.
- Gates on `d74fcd9`, the commit of the guides: prettier of the changed files and the content test of the docs site (9 of 9, libraries built from it) passed. After it only this line changed. No lint or type check: no code changed. No full `pnpm verify`, no docs build.
