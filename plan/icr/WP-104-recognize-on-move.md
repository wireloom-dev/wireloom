# WP-104: `recognize` is asked for a press only

Status: done
Requested by: agent-104 on 2026-12-23
Blocks: nothing; the text of a contract and the pipeline differ until it is answered

## Need

`FlowGesture.recognize` in `packages/primitives/src/lib/types/gestures.ts` says: "Asked for every `down`, and for a `move` of a pointer nobody owns." The second half does not work with the rest of the contract:

- A mouse that hovers has no button down. A session it starts has no end: `end` is defined as "the last owned pointer came up".
- A gesture that was refused at the press would be asked again at each move, with the target that is under the pointer then. A drag that starts in a `nodrag` area would begin as soon as the pointer leaves that area. Upstream decides once, at the press.
- Every gesture would have to check `sample.type`, and would be asked for each movement of the mouse.

ADR-0025 and the prototype ask for a press only, and no work package needs more: the finger left over from a pinch still belongs to the pinch, whose session gets its moves.

## Smallest change that would work

`packages/primitives/src/lib/types/gestures.ts`:

```diff
-   * Whether the gesture wants a pointer. Asked for every `down`, and for a `move` of a pointer
-   * nobody owns. It must not change anything.
+   * Whether the gesture wants a pointer. Asked once, when the pointer goes down. It must not
+   * change anything.
```

## Alternatives considered

- Follow the text for pointers that are down only: the second point stays.
- Do nothing: a gesture of an application may wait for a question that never comes.

## Meanwhile

The arbiter asks for `down` samples only.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/types/gestures.ts`.
