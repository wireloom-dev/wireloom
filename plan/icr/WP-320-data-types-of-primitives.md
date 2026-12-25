# WP-320: export the data types from `@wireloom/primitives`

Status: done
Requested by: agent-320 on 2026-12-24
Blocks: nothing. The guides tell a headless application to import these from `@wireloom/kernel`.

## Need
The signatures of `@wireloom/primitives` use kernel types that it does not export: `Node`, `Edge`, `Connection`, `Viewport`, `XYPosition`, `NodeChange`, `NodeChangeset`, `IsValidConnection`, `ColorMode`, `KeyCode` and about 50 more (of the 66 kernel imports in `api/primitives.api.md`, only a few such as `DragModifier` and `EdgePathFn` are exported again). The README of the layers says an application uses the primitives for its own diagram, but `(connect)` of `wlFlow` cannot be typed from that package:

```
TS2459: Module '"@wireloom/primitives"' declares 'Connection' locally, but it is not exported.
```

`@wireloom/core` re-exports them, so only a headless application is affected. It has to add `@wireloom/kernel` to its own dependencies (with pnpm it cannot import a transitive one).

## Smallest change that would work
In `packages/primitives/src/public-api.ts`, `export type { ... } from '@wireloom/kernel'` for the types that appear in its signatures.

## Alternatives considered
Document the second dependency (done for now).

## Meanwhile
The guide of the authoring modes says where the types come from.

## Outcome

Accepted 2026-12-24. The five options that are values (`ConnectionMode` and the like) are exported as values.

Done, checked in the review of WP-310: see `packages/primitives/src/public-api.ts`.
