# WP-313: the spec of the spatial indexes can read the page while it is empty

Status: done
Requested by: agent-313 on 2026-12-24
Blocks: nothing, but it fails about one time in four and stops a check

## Need

`e2e/examples/spatial-index.spec.ts` failed in the whole suite, and in 2 of 5 runs alone (Chromium, one worker). After the
click on another index the flow is made again. The spec waits for a visible node, which can still be one of the flow
before, and then for less than 200 nodes, which 0 is too. One of 8 runs with the lists written out showed 69, 69, 69 and 0 nodes
"before", and the same nodes in the same order in every other list. The library is not at fault.

## Smallest change that would work

```diff
-    await expect.poll(async () => (await shown()).length).toBeLessThan(200);
+    // The flow is made again: none of its nodes are there for a moment.
+    await expect(readout).toHaveText(/^[1-9]\d* of 447 nodes in view$/);
+    await expect.poll(async () => (await shown()).length).toBe(Number.parseInt((await readout.textContent()) ?? '', 10));
```

Not tried: the file belongs to WP-420. The readout may need the same care, if it keeps the number of the flow before.

## Alternatives considered

Nothing: the suite of the examples stays red now and then.

## Meanwhile

Nothing waits.

## Outcome

Done in another way. The readout can also keep the number of the flow before, so the spec now waits for a node that was out of view there, and until the readout and the page say the same number.
