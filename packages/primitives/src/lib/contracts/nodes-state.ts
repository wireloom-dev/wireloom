import type { Signal } from '@angular/core';
import type {
  Dimensions,
  InternalNode,
  Node,
  NodeChange,
  NodeGeometry,
  NodeHandleBounds,
  Rect,
} from '@wireloom/kernel';
import type {
  ArrayBinding,
  ArraySource,
  ElementUpdate,
  EntitySource,
  ListUpdate,
  Unregister,
  UpdateOptions,
} from '../types';

/** What the measurer found out about a node. */
export interface NodeMeasurement {
  /** The node. */
  readonly id: string;
  /** Its size. */
  readonly dimensions?: Dimensions;
  /** Its handles, relative to the node. */
  readonly handles?: NodeHandleBounds;
}

/**
 * The nodes of a flow, one signal per node and per derived value.
 *
 * Methods that take an id read signals: called in a `computed` or a template they follow that one
 * node, called elsewhere they answer with the value of this moment.
 *
 * - **Invariant.** One id has one source. Nodes, geometry and handle bounds are immutable and keep
 *   their identity until their content changes. Measured values belong to the id, not to the
 *   object: a new object with the same id keeps them, and an array of the application is never
 *   mutated.
 * - **Updates.** Written by `FlowTransactions` (user data) and the `FlowMeasurer` (measurements)
 *   only. Derived values follow on the next read; no flush is needed.
 * - **Server.** The same as in the browser. The size comes from `width` and `height`, then from
 *   `initialWidth` and `initialHeight`, the handles from `node.handles`.
 */
export abstract class NodesState {
  /** The ids in rendering order. Changes when a node is added, removed or moved in the list. */
  abstract readonly ids: Signal<readonly string[]>;
  /** The ids of the selected nodes. */
  abstract readonly selectedIds: Signal<readonly string[]>;
  /** The ids of the hidden nodes. */
  abstract readonly hiddenIds: Signal<readonly string[]>;
  /** Whether there are nodes and all visible ones have been measured. */
  abstract readonly nodesInitialized: Signal<boolean>;
  /**
   * Whether an array is connected. Without one the nodes are the ones of the directives: an `add` and
   * a `remove` are emitted, and the node comes or goes when the application changes its template.
   */
  abstract readonly arrayConnected: Signal<boolean>;
  /** Counts the changes to geometry, to handles, to `dragging` and to the set of nodes. For the spatial index. */
  abstract readonly geometryEpoch: Signal<number>;
  /** Has another value after everything that may change how a node is drawn. For the `FlowWriter`. */
  abstract readonly writeEpoch: Signal<unknown>;

  /**
   * The data of a node, as the application has it.
   *
   * @param id - the node
   */
  abstract node(id: string): Node | undefined;
  /**
   * Position, size and stacking order.
   *
   * @param id - the node
   */
  abstract geometry(id: string): NodeGeometry | undefined;
  /**
   * The handles, measured or declared.
   *
   * @param id - the node
   */
  abstract handles(id: string): NodeHandleBounds | undefined;
  /**
   * The measured size; `undefined` until there is one.
   *
   * @param id - the node
   */
  abstract measured(id: string): Dimensions | undefined;
  /**
   * The ids of the children.
   *
   * @param id - the parent
   */
  abstract children(id: string): readonly string[];
  /**
   * The node in upstream's shape, for functions of the kernel and for applications.
   *
   * @param id - the node
   */
  abstract internalNode(id: string): InternalNode | undefined;
  /**
   * Whether a directive in a template defines the node. Only its position, its size and its selection can be
   * written then: everything else is what the template says.
   *
   * @param id - the node
   */
  abstract isDeclared(id: string): boolean;
  /** All nodes in order. Follows every node; read single ones where you can. */
  abstract list(): readonly Node[];
  /** All nodes by id in upstream's shape, for functions of the kernel. Read it in handlers only. */
  abstract lookup(): ReadonlyMap<string, InternalNode>;

  /**
   * Replaces the nodes, as one transaction.
   *
   * @param nodes - the new list, or a function of the current one
   */
  abstract setNodes(nodes: ListUpdate<Node>): void;
  /**
   * Adds nodes at the end, as one transaction.
   *
   * @param nodes - one node or several
   */
  abstract addNodes(nodes: Node | readonly Node[]): void;
  /**
   * Changes fields of a node, as one transaction.
   *
   * @param id - the node
   * @param update - the fields, or a function of the node
   * @param options - whether to replace the node
   */
  abstract updateNode(id: string, update: ElementUpdate<Node>, options?: UpdateOptions): void;
  /**
   * Changes fields of the data of a node, as one transaction.
   *
   * @param id - the node
   * @param update - the fields, or a function of the node
   * @param options - whether to replace the data
   */
  abstract updateNodeData(
    id: string,
    update: ElementUpdate<Node, Partial<Node['data']>>,
    options?: UpdateOptions,
  ): void;
  /**
   * Moves a node to another parent without moving it on the screen, as one transaction. A node of a template is
   * left alone, because its parent is what the template says.
   *
   * @param id - the node
   * @param parentId - the new parent, `null` for none
   */
  abstract changeParent(id: string, parentId: string | null): void;
  /**
   * The rectangle around nodes.
   *
   * @param nodes - the nodes, or their ids
   */
  abstract getNodesBounds(nodes: readonly (Node | InternalNode | string)[]): Rect;

  /**
   * Applies changes. For `FlowTransactions` only: everything else writes a transaction.
   *
   * Called with an empty list when a live transaction that wrote here has been committed: a write-back
   * that waited for the frame is due now. `isLive` is already `false` for its elements.
   *
   * @param changes - what the interceptors and the application left
   * @param order - the ids in their new order, when the list is reordered
   */
  abstract apply(changes: readonly NodeChange[], order?: readonly string[]): void;
  /**
   * Starts a draft, for `transact`. For `FlowTransactions` only. Until it ends, `apply` is for readers
   * inside the function: nothing is written back to an array or a directive.
   *
   * @returns ends the draft and puts back what was there before, the very same objects in the same order
   */
  abstract draft(): Unregister;
  /**
   * Takes over measurements. For the `FlowMeasurer` only, which writes the sizes to the nodes with
   * a transaction as well, so the application sees them.
   *
   * @param measurements - what was measured, together in one step
   */
  abstract setMeasurements(measurements: readonly NodeMeasurement[]): void;
  /**
   * The ids of the nodes that moved, changed their size or their handles, started or stopped being dragged,
   * came or went since the last call. For the `SpatialService` and for an edge layer that draws, of which each has
   * a log of its own. The one of the layer starts with its first call and names nothing from before.
   *
   * @param reader - who asks
   */
  abstract takeChangedIds(reader?: 'spatial' | 'layer'): readonly string[];
  /**
   * The nodes that may have to be drawn differently since the last call, by id. The number is 0 when its edges
   * stay as they are. For the `FlowWriter` only. While a draft of `transact()` is there it returns nothing.
   */
  abstract takeWrites(): ReadonlyMap<string, number>;
  /**
   * Fills the state from an array and writes changes back to it.
   *
   * Several arrays may be connected. The one whose `sync()` last found an array, bound or initial,
   * fills the state; one that has none leaves it alone. `<wl-flow-provider>` connects its
   * `initialNodes` this way.
   *
   * @param source - the array and how to write it
   */
  abstract connectArray(source: ArraySource<Node>): ArrayBinding;
  /**
   * Adds one node that is defined elsewhere, by a directive in a template. A second source for an
   * id is reported and ignored.
   *
   * @param source - the node and how to write it
   */
  abstract attach(source: EntitySource<Node>): Unregister;
}
