import type { Node, XYPosition } from '@wireloom/primitives';

/** What a palette item makes: a node without its place and, unless you give one, without an id. */
export type NodeSourceItem = Partial<Omit<Node, 'id' | 'position'>>;

/** The input of the command `dnd.insert`. */
export interface DndInsertOptions extends NodeSourceItem {
  /**
   * The `position` of the new node, in flow coordinates.
   *
   * Without it the node goes to the centre of the viewport, beside any node that is there already.
   */
  readonly position?: XYPosition;
}

/** What the template of a drag preview gets. */
export interface NodeSourcePreviewContext {
  /** The item being dragged, also as `let-item`. */
  readonly $implicit: NodeSourceItem;
  /** Whether a release here would make a node. */
  readonly over: boolean;
}
