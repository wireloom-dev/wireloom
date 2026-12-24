import type { XYPosition } from '@wireloom/kernel';
import type { FlowPart } from '@wireloom/primitives';

/**
 * Where a control of an edge is among the others. An edge with n control points has 2n + 1 of them, from the source to
 * the target: one that adds a point and a control point in turns.
 */
export interface Slot {
  /** A control point, or the place between two where one can be added. */
  readonly kind: 'point' | 'add';
  /** The index of the control point, or the one a new one gets. */
  readonly index: number;
}

/** A control on the canvas. */
export interface PlacedSlot extends Slot {
  /** Its middle, in flow coordinates. */
  readonly at: Readonly<XYPosition>;
}

/** A slot of an edge. */
export interface EdgeSlot extends Slot {
  readonly edge: string;
}

/** The number of the control in the order they are in. */
export const orderOf = ({ kind, index }: Slot): number => 2 * index + (kind === 'point' ? 1 : 0);

const prefix = 'wlEdgePoint';

/** The name of the part a control is. */
export const nameOf = ({ kind, index }: Slot): string => `${prefix}:${kind}:${String(index)}`;

/** What the element of a control is for the input of the flow. */
export const partOf = ({ edge, kind, index }: EdgeSlot): FlowPart => ({
  kind: 'custom',
  name: nameOf({ kind, index }),
  id: edge,
});

/** The control a part is, `null` for every other part. */
export function slotOf(part: FlowPart | undefined): EdgeSlot | null {
  if (part?.kind !== 'custom' || part.id === undefined) return null;
  const [name, kind, index] = part.name.split(':');
  return name === prefix && (kind === 'point' || kind === 'add') ? { edge: part.id, kind, index: Number(index) } : null;
}
