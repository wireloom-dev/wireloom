# ADR-NNNN: Where a resize differs from upstream

Status: Provisional · Date: 2026-12-23 · Proposed by WP-029

## Context

The resize session ports `XYResizer.ts` and the change handler of `NodeResizeControl.tsx` (React) at the pinned commit.
In three situations upstream moves nodes that the user did not move. US-029-03 asks that no child moves on screen, and
that a control on the left or the top moves the node, so both cannot be had.

1. **A coordinate of 0 counts as no coordinate.** For a node with `expandParent` upstream tests `change.x ? … : undefined`,
   and sends no position at all when one coordinate is missing. A child at the top edge of its parent has `y: 0`. Resized
   from the left it gets its new width but not its new position, while its own children are moved to compensate.
2. **The parent grows around a rectangle the node does not have.** The rectangle of an `expandParent` node is computed with
   the origin of the parent instead of the one of the node. When the two differ, the parent grows although the node is inside.
3. **`resizeDirection` limits the size and not the position.** With `horizontal`, a corner control at the top keeps the
   height but still moves the node, and its children, up and down.

## Decision

1. 0 is a coordinate like any other.
2. The parent grows around the rectangle the node has on the canvas.
3. An axis that `resizeDirection` excludes keeps its size and its position. A movement along that axis alone is no frame.

Everything else equals upstream. A node without a width or a height has no aspect ratio to keep; upstream gives it `NaN`.

## Consequences

- Children never move on screen while their parent is resized; a property test holds this over generated layouts.
- `resize.oracle.spec.ts` compares the session twice: with upstream as it is on every input where none of the three applies,
  and with upstream plus these corrections on all inputs. The oracle wants the number of an accepted decision for a
  `deviation`; with one, the two tests can become one.
- An application that ported a workaround for one of these gets a different result.

## Alternatives considered

- **Copy upstream exactly.** US-029-03 is then not met, and a group that touches the top of its parent cannot be resized
  from the left.
- **Correct only the compensation of the children.** The children stay, but the node still slides or stays behind.
