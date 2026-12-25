# WP-103: three small additions to the `ViewportState` contract

Status: done
Requested by: agent-103 on 2026-12-23
Blocks: exact parity of two event details, and `(viewportChange)` in controlled mode; everything else is built

## Need

1. **A transition centred on a point.** A double click zooms around the pointer with a transition. `setViewport()` centres the smooth way on the middle of the container, so the point under the pointer would wander off during the 250 ms and come back at the end. Upstream also hands the double click to `onMoveStart`, `onMove` and `onMoveEnd`.
2. **A start that already shows a viewport.** With `panOnScroll`, upstream reports the first turn of the wheel as `onMoveStart` alone, with the viewport after it. `beginMovement(event)` always starts with the viewport before, so we send `(moveStart)` and then `(move)` for that sample.
3. **A controlled flow that tells `(viewportChange)`.** The contract says `ViewportSource.write` is never called for a `controlled` flow with a bound viewport. React Flow calls `onViewportChange` exactly there, and `[viewport]="v()" (viewportChange)="v.set($event)" controlled` is how its example "controlled viewport" would be ported. Today such a parent has to listen to `(move)`.

## Smallest change that would work

All optional, so no caller and no fake changes. In `packages/primitives/src/lib/contracts/viewport-state.ts`:

```ts
abstract setViewport(
  viewport: Viewport,
  options?: ViewportHelperFunctionOptions & {
    /** The point of the container the transition is centred on; its centre by default. */
    readonly point?: Readonly<XYPosition>;
    /** The native event behind it. */
    readonly event?: MouseEvent;
  },
): Promise<boolean>;

/** @param viewport - what the start shows already; its `(moveStart)` stands for the first `(move)` */
abstract beginMovement(event: MouseEvent | null, viewport?: Viewport): ViewportMovement;
```

and in the comment of `ViewportSource.write`: "Writes the viewport back. For a `controlled` flow with a bound viewport it is a proposal: the flow goes on showing what is bound."

## Alternatives considered

- Leave 1 as it is: works today, because `DefaultViewportState.setViewport` already takes both fields and the double-click gesture passes them. The type of the contract does not say so, and another implementation would ignore them.
- Leave 2: a listener of `(move)` hears one event more than in React Flow, and the conformance suite (WP-304) will report the order.
- Leave 3: documented migration to `(move)`.

## Meanwhile

1 works through the implementation. For 2 the extra `(move)` is sent and written down in the report. For 3 the contract is followed as written.

## Outcome

Accepted 2026-12-23, all three points. A controlled flow now sends `(viewportChange)` as a proposal.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/contracts/viewport-state.ts`.
