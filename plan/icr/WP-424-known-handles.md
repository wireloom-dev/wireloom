# WP-424: a node that comes back is not measured differently

Status: accepted
Requested by: agent-424-lod on 2026-12-24
Blocks: "the size and the handles of a node are not measured again" of the level of detail. It is the same today with `onlyRenderVisibleElements`

## Need

An element that enters the page is measured, also when the flow knows its size and its handles from before. The size is compared and nothing happens. The handles are read from the page as it is shown, and the browser puts an element on a sixty-fourth of a pixel, so at another zoom each handle is read a few hundredths of a unit beside its old place. `sameHandleBounds` compares exactly, takes it for a move, and the node, its edges and the spatial index are written again.

It happens to every node that comes back into view with `onlyRenderVisibleElements` at another zoom, and to every node that comes back with `levelOfDetail`. In a browser test 12 of 13 nodes got other handles, none of them by a tenth of a unit. Nobody sees it, and it is work.

## Smallest change that would work

`packages/primitives/src/lib/state/nodes/handle-bounds.ts`:

```diff
+/** Closer than this, in units of the flow, two places are one: a browser rounds to a part of a pixel. */
+const isNear = (a: unknown, b: unknown): boolean =>
+  a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.1);
+
+const sameHandle = (a: HandleBounds, b: HandleBounds | undefined): boolean =>
+  b !== undefined && (Object.keys({ ...a, ...b }) as (keyof HandleBounds)[]).every((key) => isNear(a[key], b[key]));
+
 const sameList = (a: readonly HandleBounds[] | null, b: readonly HandleBounds[] | null): boolean =>
-  a === b || (a?.length === b?.length && (a ?? []).every((handle, index) => shallowEqual(handle, b?.[index])));
+  a === b || (a?.length === b?.length && (a ?? []).every((handle, index) => sameHandle(handle, b?.[index])));
```

Not built: the file belongs to WP-312 now, and the primitives have few bytes left. The reading itself stays, eight nodes in one pass of the measurer in a frame.

To leave out the reading as well, `DefaultFlowMeasurer` would keep the size of a node whose element goes, and `DefaultHandleRegistry.register` would not ask for a measurement when the state has bounds for that handle. That misses handles that have moved while the node had no element, so I do not propose it.

## Alternatives considered

- Doing it in the renderer: it cannot, the measurer hears of each element by itself.
- Nothing: a handful of nodes is written once more in each frame of a return.

## Meanwhile

A browser test of the renderer holds that the size keeps its identity and that no handle moves by a tenth of a unit.

## Outcome

Accepted, once WP-312 has left the file, if the primitives have the room. It also saves work for every flow with `onlyRenderVisibleElements` at another zoom. After WP-312 the primitives have 17 B left, so it waits until after 1.0: nobody sees the difference, it only saves work.
