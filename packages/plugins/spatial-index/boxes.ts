import type { Box } from '@wireloom/kernel';

/**
 * Boxes in one block of numbers: `x, y, x2, y2, x, y, ...`. A query reads many of them, and they are next to each
 * other in memory, which an object for each would not be.
 */
export type Boxes = Float64Array<ArrayBuffer>;

export const boxesFor = (count: number): Boxes => new Float64Array(count * 4);

/** A number of a block. Nobody asks for one outside of it, but the compiler cannot know. */
export const read = (boxes: Boxes, at: number): number => boxes[at] ?? NaN;

/**
 * Whether a box of a block shares a point with another box, a border included. A box that is no number never does.
 *
 * @param boxes - the block
 * @param index - which box of the block
 * @param area - the other box
 */
export const meetsAt = (boxes: Boxes, index: number, area: Readonly<Box>): boolean =>
  read(boxes, index * 4) <= area.x2 &&
  read(boxes, index * 4 + 1) <= area.y2 &&
  read(boxes, index * 4 + 2) >= area.x &&
  read(boxes, index * 4 + 3) >= area.y;

/**
 * Writes a box into a block.
 *
 * @param boxes - the block
 * @param index - which box of the block
 * @param box - what to write
 * @returns whether that changes anything
 */
export function write(boxes: Boxes, index: number, { x, y, x2, y2 }: Readonly<Box>): boolean {
  const at = index * 4;
  const isSame =
    read(boxes, at) === x && read(boxes, at + 1) === y && read(boxes, at + 2) === x2 && read(boxes, at + 3) === y2;
  if (isSame) return false;
  boxes[at] = x;
  boxes[at + 1] = y;
  boxes[at + 2] = x2;
  boxes[at + 3] = y2;
  return true;
}

/**
 * The box around some boxes of a block that follow each other. One that is no number is left out.
 *
 * @param boxes - the block
 * @param from - the first of them
 * @param to - the one after the last
 */
export function boxAround(boxes: Boxes, from: number, to: number): Box {
  let x = Infinity;
  let y = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (let at = from * 4; at < to * 4; at += 4) {
    if (read(boxes, at) < x) x = read(boxes, at);
    if (read(boxes, at + 1) < y) y = read(boxes, at + 1);
    if (read(boxes, at + 2) > x2) x2 = read(boxes, at + 2);
    if (read(boxes, at + 3) > y2) y2 = read(boxes, at + 3);
  }
  return { x, y, x2, y2 };
}
