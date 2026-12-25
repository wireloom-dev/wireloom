# WP-403: an interceptor of a resize should know the limits of the control

Status: done
Requested by: agent-403 on 2026-12-24
Blocks: nothing. A known gap of the helper lines: a snap can pass a limit of the control by up to the tolerance

## Need

Helper lines change the size in the frames of a resize, through `transactions.intercept()`. `minWidth`, `maxWidth`, `minHeight` and `maxHeight` are inputs of the control, and nothing in the frame or in its meta tells them. With `maxWidth="200"` and a line at 203 the node gets a width of 203.

## Smallest change that would work

The meta of the transaction carries the limits, as it carries the gesture.

`packages/kernel/src/lib/model/transaction.ts`:

```diff
   /** Whether it is a frame of a transaction that is still running. */
   live?: boolean;
+  /** The smallest and the largest size a resize may give the node. */
+  limits?: ResizeLimits;
 }>;
```

`packages/primitives/src/lib/resize/resize.ts`, in `run()`:

```diff
-    const transaction = this.transactions.begin({ origin: 'user', label: 'resize', gesture: this.name });
+    const { minWidth, minHeight, maxWidth, maxHeight } = this.contextOf(control).options;
+    const limits = { minWidth, minHeight, maxWidth, maxHeight };
+    const transaction = this.transactions.begin({ origin: 'user', label: 'resize', gesture: this.name, limits });
```

The plugin then narrows the bounds it has already, in `ResizeFrames.bounds()`, and gets a test.

## Alternatives considered

- **Do nothing.** The guide says so, and that a tolerance of 0 is exact.
- **Resize modifiers** beside the drag modifiers, which run in the session before the limits. That is the better seam: the outputs `(resize)` and `(resizeEnd)` would tell the snapped size too, and most of `resize-frames.ts` could go, because the plugin would no longer rewrite the changes of a gesture. It is a new contract in the kernel and the primitives, so it is not the smallest change. Worth a decision before 1.0.

## Meanwhile

Everything else is done. Extents, parents, children bound to the node and the default smallest size of 10 are respected.

## Outcome

Accepted in the better form: resize modifiers, which run before the limits of the control. WP-310 decides on the contract in its API review and applies it, because the primitives are close to their size limit. If the bytes do not allow it, the limits go into the meta as proposed. Until then the guide names the gap.

Done 2026-12-24 in WP-310 with `withResizeModifiers()`. A modifier gets the absolute rectangle and returns another one; the control then goes to its sides and every limit counts again. The helper lines still leave out lines behind an extent, or one of them would hide a line before it.
