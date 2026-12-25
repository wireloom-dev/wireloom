import type { InternalNode, Rect, Viewport, XYPosition } from '../../model/index.js';

/** What a {@link ResizeModifier} may look at. */
export type ResizeModifierContext = Readonly<{
  /** The node that is resized. */
  nodeId: string;
  /** Every node by id, as it was before this step. */
  nodes: ReadonlyMap<string, InternalNode>;
  /** The absolute rectangle of the node when the resize began. A side that is still there has not moved. */
  start: Readonly<Rect>;
  /** Whether width and height keep their ratio. */
  keepAspectRatio: boolean;
  /** The pointer in flow coordinates, `null` for a resize without one, as with the arrow keys. */
  pointer: Readonly<XYPosition> | null;
  /** The current viewport, for distances in screen pixels. */
  viewport: Readonly<Viewport>;
}>;

/**
 * A step of a resize. Modifiers run in order, behind the grid. Then the limits of the control, the extents and the
 * aspect ratio hold for the result, so a modifier cannot break them.
 *
 * @param rect - the absolute rectangle the node would get
 * @param context - what the modifier may look at
 * @returns the rectangle to use. Only the sides that move count
 */
export type ResizeModifier = (rect: Readonly<Rect>, context: ResizeModifierContext) => Readonly<Rect>;
