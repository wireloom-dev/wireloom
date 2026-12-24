import type { InternalNode, Viewport, XYPosition } from '../../model/index.js';

/** What a {@link DragModifier} may look at. */
export type DragModifierContext = Readonly<{
  /** Every node by id, as it was before this step. */
  nodes: ReadonlyMap<string, InternalNode>;
  /** The absolute positions of the moved nodes when the drag began. */
  startPositions: ReadonlyMap<string, Readonly<XYPosition>>;
  /** The pointer in flow coordinates, `null` when nodes move without one, as with the arrow keys. */
  pointer: Readonly<XYPosition> | null;
  /** The current viewport, for distances in screen pixels. */
  viewport: Readonly<Viewport>;
}>;

/**
 * A step of the position pipeline of a drag. Modifiers run in order: the grid first, then the ones
 * of the application, then the extents limit the result. A modifier sees all moved nodes together,
 * so it can shift a selection as one.
 *
 * @param positions - the proposed absolute positions by node id
 * @param context - what the modifier may look at
 * @returns the positions to use; a node that is left out keeps its proposed position
 */
export type DragModifier = (
  positions: ReadonlyMap<string, Readonly<XYPosition>>,
  context: DragModifierContext,
) => ReadonlyMap<string, Readonly<XYPosition>>;
