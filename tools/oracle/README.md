# `@wireloom/oracle`: differential tests

For kernel work packages. The same generated input goes into your function and into the pinned xyflow function; the results are compared. Private, never published; only test files may import it.

## Writing one

File: `<name>.oracle.spec.ts`, next to the source in `packages/kernel`. It runs with `pnpm test:kernel` and `pnpm verify`.

```ts
import * as fc from 'fast-check';
import { arbitraries, differential, geometry } from '@wireloom/oracle';
import { getBoundsOfRects } from './rects.js';

differential(
  'geometry.getBoundsOfRects',
  fc.record({ a: arbitraries.rect(), b: arbitraries.rect() }),
  ({ a, b }) => getBoundsOfRects(a, b),
  ({ a, b }) => geometry.getBoundsOfRects(a, b),
);
```

- The name is unique across the repository and starts with the kernel area.
- The input is plain data (it is cloned for each side and recorded as JSON). Build class instances inside the functions, e.g. `new changes.NodeChangeset(list)`.
- Return what you want compared, including anything a function wrote into the maps it was given.
- Both sides throwing counts as a match; the messages are not compared.

A failure prints the shrunk input. Paste it as `examples: [ ... ]` in the options to keep it as a regression case.

## Where the reference functions are

| Namespace | Contents |
|---|---|
| `geometry` | clamping, boxes, rects, point conversion, node sizes |
| `graph` | queries, edge lists, lookups, hierarchy, z order |
| `changes` | change creators, changesets, applying them, selection changes |
| `edges` | paths, edge positions, markers, edge labels |
| `viewport` | fit and pan math, toolbar transform, d3 `interpolate`, `interpolateZoom`, `constrain`, `zoomIdentity` |
| `drag`, `handle`, `resizer` | the pure rules of those interactions |

`arbitraries` has generators for nodes (`sizes: 'always' | 'never' | 'mixed'`), hierarchies, edges, graphs, handles, viewports, extents and change lists.

What needs a DOM is not here (`getHandleBounds`, `updateNodeInternals`, `isAttributionVisible`, the XY classes); WP-304 compares it in a browser. A missing pure function is an interface change request.

## Tolerances

Default `tolerance: 0`, exact (`-0` equals `0`, `NaN` equals `NaN`). A tolerance is an absolute difference per number, also per number inside a string such as an SVG path, and needs a comment saying why. Port the upstream order of operations before reaching for one. `1e-9` is the usual size for reordered floating point arithmetic.

## Deliberate deviations

Never loosen the tolerance or the generator to hide a difference. Record it next to the test with the ADR that allows it:

```ts
{
  deviation: {
    adr: 'ADR-0000',
    reason: 'Zoom is capped at 4.',
    expect: (input, theirs) => Math.min(theirs as number, 4),
  },
}
```

`expect` returns what your function must give; return `theirs` for inputs where nothing differs.

## Live or golden (decision D11)

`ORACLE_MODE=live` (default) calls the installed package. `ORACLE_MODE=golden` compares with the recordings in `golden/` and never calls `theirs`; the test does not change. A recording is tied to the name, seed, run count and generator, and fails as stale when any of them changes.

```sh
pnpm --filter @wireloom/oracle record
```

records all of them again, with identical bytes for identical tests. `golden/` belongs to this package, so a work package that adds a comparison while golden mode is in use asks the integrator to record.
