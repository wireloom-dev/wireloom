import { signal, untracked, type Signal, type WritableSignal } from '@angular/core';
import type { Dimensions, InternalNode, Node, NodeGeometry, NodeHandleBounds } from '@wireloom/kernel';
import type { EntitySource } from '../../types';
import { sameSize } from '../../utils/equality';

/** The parts of a node that say where it hangs. */
export interface Place {
  readonly parentId: string | undefined;
  /** Whether it must stay inside its parent. */
  readonly inParent: boolean;
}

/** The parts of a node that are counted. */
export interface Flags {
  readonly selected: boolean;
  readonly hidden: boolean;
  /** Visible and not measured yet. */
  readonly waiting: boolean;
}

/** A geometry and what it was made of. With the same ingredients it is the same. */
export interface KnownGeometry {
  readonly geometry: NodeGeometry;
  readonly node: Node;
  readonly size: Dimensions | undefined;
  readonly parent: NodeGeometry | undefined;
  readonly isParent: boolean;
  /** What all nodes have in common. */
  readonly common: unknown;
}

/**
 * Everything there is about one id, as long as the node exists. What is optional is made when it is
 * first needed, so a node nobody looks at is one signal.
 */
export interface NodeSlot {
  readonly id: string;
  /** The node, the signal of the directive that defines it, or nothing once it is gone. */
  readonly cell: WritableSignal<Node | Signal<Node> | undefined>;
  /** The directive that defines the node; none for a node of the array. */
  source: EntitySource<Node> | undefined;
  /** What the browser measured. It belongs to the id and survives a new object. */
  size?: WritableSignal<Dimensions | undefined>;
  bounds?: WritableSignal<NodeHandleBounds | undefined>;
  /** The children that come from the array. */
  children?: WritableSignal<readonly string[]>;
  geometry?: Signal<NodeGeometry | undefined>;
  /** The geometry that was worked out last, with what it was made of. */
  known?: KnownGeometry;
  declaredBounds?: Signal<NodeHandleBounds | undefined>;
  internal?: Signal<InternalNode | undefined>;
  place?: Signal<Place>;
  flags?: Signal<Flags>;
}

/** A slot for a node that is about to come. */
export const createSlot = (id: string): NodeSlot => ({
  id,
  cell: signal<Node | Signal<Node> | undefined>(undefined),
  source: undefined,
});

/** The node now, without following it. */
export function nodeIn(slot: NodeSlot | undefined): Node | undefined {
  const value = slot && untracked(slot.cell);
  return typeof value === 'function' ? untracked(value) : value;
}

/** The size of a slot, to read or to write. */
export const sizeOf = (slot: NodeSlot): WritableSignal<Dimensions | undefined> =>
  (slot.size ??= signal<Dimensions | undefined>(undefined));

/** The measured handles of a slot, to read or to write. */
export const boundsOf = (slot: NodeSlot): WritableSignal<NodeHandleBounds | undefined> =>
  (slot.bounds ??= signal<NodeHandleBounds | undefined>(undefined));

/** The size a node carries itself, when it has both sides. */
export function carriedSize({ measured }: Node): Dimensions | undefined {
  return measured?.width === undefined || measured.height === undefined ? undefined : (measured as Dimensions);
}

/** The node with what the browser measured, which wins over what the object says. */
export const withSize = (node: Node, size: Dimensions | undefined): Node =>
  !size || sameSize(node.measured, size) ? node : Object.assign({}, node, { measured: size });

/**
 * The size to go on with after a new object came, given the size so far. An object that sets `width` or
 * `height` together with a new measured size, as a resize does, is ahead of the browser. Any other
 * measured size is a copy of an older measurement.
 */
export function sizeAfter(size: Dimensions, before: Node | undefined, after: Node): Dimensions {
  const carried = carriedSize(after);
  if (!carried || (before && sameSize(carried, before.measured)) || sameSize(carried, size)) return size;
  const { width, height } = carried;
  const ahead = (width === size.width || width === after.width) && (height === size.height || height === after.height);
  return ahead ? { width, height } : size;
}
