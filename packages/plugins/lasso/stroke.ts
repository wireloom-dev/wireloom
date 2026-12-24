/*
 * A stroke as data: how one becomes a node, and what of a loaded node can be drawn. No Angular.
 */
import type { Node, XYPosition } from '@wireloom/kernel';
import { boundsOf } from './geometry';

/** The type of the nodes that are strokes. */
export const freehandType = 'freehand';

/** What a stroke node keeps in `data`. It is plain data, so it is saved and loaded with the flow. */
export interface FreehandData extends Record<string, unknown> {
  /** The points of the line, from the top left corner of the node. */
  readonly points: readonly (readonly [number, number])[];
  /** The colour of the line, any CSS colour. */
  readonly color: string;
  /** How wide the line is, in flow coordinates. */
  readonly width: number;
}

/** A node that is a stroke. */
export type FreehandNodeType = Node<FreehandData, typeof freehandType>;

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * The node of a stroke. Its place and its size are those of the points, with room for the width of the line.
 *
 * @param id - its id
 * @param points - the line in flow coordinates, two points or more
 * @param color - the colour of the line
 * @param width - the width of the line
 */
export function strokeNode(
  id: string,
  points: readonly Readonly<XYPosition>[],
  color: string,
  width: number,
): FreehandNodeType {
  const bounds = boundsOf(points);
  const room = width / 2;
  const corner = { x: round(bounds.x - room), y: round(bounds.y - room) };
  return {
    id,
    type: freehandType,
    position: corner,
    // The position is that of the top left corner, whatever `nodeOrigin` of the flow says.
    origin: [0, 0],
    width: round(bounds.width + width),
    height: round(bounds.height + width),
    connectable: false,
    ariaLabel: 'Freehand stroke',
    // The box of a stroke around some nodes must not take their clicks: only the line is hit.
    style: { pointerEvents: 'none' },
    data: { points: points.map(({ x, y }) => [round(x - corner.x), round(y - corner.y)] as const), color, width },
  };
}

/** What can be drawn of the data of a node. */
export interface Stroke {
  readonly line: readonly XYPosition[];
  readonly color: string;
  readonly width: number;
  /** The `viewBox` in which the line lies. A node that is resized stretches it. */
  readonly box: string;
}

const isPoint = (value: unknown): value is readonly [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((part) => Number.isFinite(part));

/**
 * Reads the data of a node, which may come from a file or from an agent.
 *
 * @returns the stroke, or `null` when there is nothing that could be drawn
 */
export function readStroke(data: Readonly<Record<string, unknown>>): Stroke | null {
  const { points, color, width } = data;
  if (!Array.isArray(points) || !points.every(isPoint) || points.length < 2) return null;
  const wide = typeof width === 'number' && width > 0 && Number.isFinite(width) ? width : 1;
  const line = points.map(([x, y]) => ({ x, y }));
  const bounds = boundsOf(line);
  const room = wide / 2;
  const box = [bounds.x - room, bounds.y - room, bounds.width + wide, bounds.height + wide];
  return { line, color: typeof color === 'string' ? color : 'currentColor', width: wide, box: box.join(' ') };
}
