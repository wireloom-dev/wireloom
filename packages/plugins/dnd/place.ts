import type { Dimensions, Node, Viewport, XYPosition } from '@wireloom/primitives';

/** The point of the flow in the middle of what is seen, on the grid when there is one. */
export function centreOf(
  { x, y, zoom }: Viewport,
  { width, height }: Dimensions,
  grid?: readonly [number, number],
): XYPosition {
  const centre = { x: (width / 2 - x) / zoom, y: (height / 2 - y) / zoom };
  if (!grid) return centre;
  return { x: Math.round(centre.x / grid[0]) * grid[0], y: Math.round(centre.y / grid[1]) * grid[1] };
}

/** The first place from `start`, step by step to the right and down, that no top level node starts at. */
export function freePlace(start: XYPosition, step: XYPosition, nodes: readonly Node[]): XYPosition {
  let place = start;
  const covers = ({ parentId, position }: Node): boolean =>
    parentId === undefined && Math.abs(position.x - place.x) < 1 && Math.abs(position.y - place.y) < 1;
  while (nodes.some(covers)) place = { x: place.x + step.x, y: place.y + step.y };
  return place;
}
