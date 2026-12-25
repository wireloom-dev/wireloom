# WP-131: the part `reconnect-anchor` names its drag threshold

Status: done
Requested by: agent-131 on 2026-12-23
Blocks: nothing; it replaces a workaround

## Need

`wlReconnectAnchor` has the input `dragThreshold`, and the gesture `reconnect` needs it when the pointer goes down. The two are in different features, so they meet in the registered `FlowPart`, which has no field for it.

## Smallest change that would work

`packages/primitives/src/lib/types/samples.ts`:

```diff
       /** The end of the edge that moves. */
       readonly type: HandleType;
+      /** How many pixels the pointer moves before the end does. The option `connectionDragThreshold` by default. */
+      readonly dragThreshold?: number | undefined;
```

With it `packages/primitives/src/lib/connection/gestures.ts` loses the function `thresholdOf` and reads `part.dragThreshold ?? untracked(this.threshold)`, and `wl-reconnect-anchor.ts` registers a plain object. `api/primitives.api.md` gets the field.

Tried here with both changes: type check, lint and the specs of `connection/` and `reconnect/` pass. Reverted.

## Alternatives considered

- A token or a service for the anchors of a flow: more code, and one more thing to look up for a single number.
- Nothing: it works, but the contract between the two files is only in their comments.

## Meanwhile

The directive puts the number into the part without a declared field, and the gesture checks for it with `in` and `typeof`.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/types/samples.ts`.
