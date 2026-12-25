# WP-120: a path as cubic curves, for the scene of an edge layer

Status: done
Requested by: agent-120 on 2026-12-23
Blocks: nothing of WP-120; the quality and the speed of WP-421 and WP-422

## Need

`EdgeScene.curves` wants cubic curves of eight numbers. An `EdgePathFn` returns a path as text, and that is the only thing `withEdgePaths()` registers. The kernel reads such a text (`parsePath` in `packages/kernel/src/lib/edges/path-geometry.ts` turns `M`, `L`, `Q` and `C` into lines and cubic curves) but gives nobody the segments: `samplePath(path, maxError)` returns points. So `wlEdgeLayer` cannot hand a curve to a renderer as the curve it is.

## Smallest change that would work

In `packages/kernel/src/lib/edges/path-geometry.ts`, next to `samplePath`, and in the row "edge helpers" of the glossary:

```ts
/**
 * A path as cubic curves, eight numbers each: start, two control points, end. A straight line is a
 * curve whose control points lie on it. The curves of an edge layer (`EdgeScene`) have this form.
 *
 * @throws when the path has other commands than `M`, `L`, `Q` and `C` with absolute coordinates
 */
export function getPathCurves(path: string): number[] {
  return parsePath(path).segments.flatMap((segment) => {
    const [a, b, c, d] = isLine(segment)
      ? [segment[0], mix(segment[0], segment[1], 1 / 3), mix(segment[0], segment[1], 2 / 3), segment[1]]
      : segment;
    return [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y];
  });
}
```

Then `pathCurves` in `packages/primitives/src/lib/edge/edge-scene.ts` goes away and its one caller, `wl-edge-layer.ts`, calls `getPathCurves`. Neither `EdgePathFn` nor `EdgeLayer` has to change.

## Alternatives considered

- **Path functions that return curves as well.** Every `EdgePathFn` of an application would have to do it, and React Flow's functions do not.
- **A second parser in `edge/`.** The same grammar twice, and geometry belongs in the kernel.
- **Nothing.** It works, see below, at a price: a bezier edge becomes several straight pieces instead of one curve, so the buffers are larger, a zoom above about 5 shows the corners, and the number of pieces changes while a node moves. Then `wlEdgeLayer` has to call `setScene` where `update` would do.

## Meanwhile

`pathCurves` asks `samplePath` for points that are at most 0.1 flow units off and writes straight curves between them. A type whose path the kernel cannot read stays in SVG. Nothing waits.

## Outcome

Accepted 2026-12-23 as proposed. `pathCurves` is gone.

Done, checked in the review of WP-310: see `packages/kernel/src/lib/edges/path-geometry.ts`.
