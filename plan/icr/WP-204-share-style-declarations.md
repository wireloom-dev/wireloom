# WP-204: one function that turns `StyleDeclarations` into CSS

Status: done
Requested by: agent-204 on 2026-12-23
Blocks: nothing, nice to have

## Need

`handleStyle` and `lineStyle` of `<wl-node-resizer>` are `StyleDeclarations`: names may be in camel case and numbers are pixels, as in React. Angular's `[style]` drops a number without a unit. The conversion exists twice, and neither copy can be imported from a secondary entry point: `toDeclarations` in `packages/primitives/src/lib/node/declarations.ts`, and `toCssDeclarations` in `packages/core/src/lib/edges/edge-inputs.ts`. I had to write a third, in `packages/core/node-resizer/css-declarations.ts`.

## Smallest change that would work

Export the one of the primitives, which is the most complete. In `packages/primitives/src/lib/node/index.ts`:

```diff
+export { toDeclarations, type Declarations } from './declarations';
```

Then `css-declarations.ts` goes, and `node-resizer.ts` calls `toDeclarations`. The edges of the kit can follow.

## Alternatives considered

- Leave it: three lists of unitless properties that can drift apart. The one of the edges and mine know fewer names.

## Meanwhile

The third copy is in use and tested.

## Outcome

Declined 2026-12-23 for now: a public name for a helper is a high price before 1.0. WP-310 brings the three copies together, with the two attribute writers of the kit (`nodes/node-attributes.ts` and `edges/element-attributes.ts`), and decides where the shared one lives.

Done 2026-12-24 in WP-310: `toDeclarations()` of the primitives is exported for the kit, marked `@internal`, and the two copies are gone. The edges write their attributes with the writer of the nodes and handles.
