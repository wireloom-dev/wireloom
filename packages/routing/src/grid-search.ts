import type { Exits, Point, Sides } from './shapes';

/** What a corner costs, as the length of a detour that is as bad. */
const BEND = 50;
/** More crossings than this are not searched: it would take longer than a frame. */
const MAX_CROSSINGS = 250_000;

/** What a search has found out. */
export interface SearchResult {
  /** The line from one exit to the other, if there is one. */
  readonly line?: readonly Point[];
  /** Whether both ends reach the border of the area, so that there may be a way outside of it. */
  readonly open: boolean;
}

/** Entries by their cost, the cheapest first and of equal ones the one that came last, which is closer to the goal. */
class Queue {
  private readonly heap: { readonly cost: number; readonly order: number; readonly state: number }[] = [];
  private count = 0;

  push(state: number, cost: number): void {
    const { heap } = this;
    const entry = { cost, order: this.count++, state };
    let at = heap.length;
    while (at > 0) {
      const above = (at - 1) >> 1;
      const parent = heap[above];
      if (!parent || !isBefore(entry, parent)) break;
      heap[at] = parent;
      at = above;
    }
    heap[at] = entry;
  }

  pop(): number | undefined {
    const { heap } = this;
    const [first] = heap;
    const last = heap.pop();
    if (!first || !last || heap.length === 0) return first?.state;
    let at = 0;
    for (;;) {
      const left = heap[2 * at + 1];
      const right = heap[2 * at + 2];
      const least = right && left && isBefore(right, left) ? right : left;
      if (!least || !isBefore(least, last)) break;
      heap[at] = least;
      at = least === left ? 2 * at + 1 : 2 * at + 2;
    }
    heap[at] = last;
    return first.state;
  }
}

const isBefore = (
  a: { readonly cost: number; readonly order: number },
  b: { readonly cost: number; readonly order: number },
): boolean => a.cost < b.cost || (a.cost === b.cost && a.order > b.order);

/** The numbers in a range, sorted and each once. */
const linesIn = (values: readonly number[], from: number, to: number): number[] =>
  [...new Set([from, ...values, to])].filter((value) => value >= from && value <= to).sort((a, b) => a - b);

/** The first index whose value is greater than `value`, or not less than it. */
function firstAfter(lines: readonly number[], value: number, orEqual: boolean): number {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    const found = lines[middle] ?? Infinity;
    if (found > value || (orEqual && found === value)) high = middle;
    else low = middle + 1;
  }
  return low;
}

/**
 * The shortest line at right angles that goes through no wall, where a corner counts as a detour. The line runs on
 * a grid: the borders of the walls and of the area, and the two ends.
 *
 * @param exits - what to connect
 * @param walls - what not to cross
 * @param area - what not to leave
 */
export function searchLine({ from, to, out, into }: Exits, walls: readonly Sides[], area: Sides): SearchResult {
  const xs = linesIn(
    [from.x, to.x, (from.x + to.x) / 2, ...walls.flatMap(({ left, right }) => [left, right])],
    area.left,
    area.right,
  );
  const ys = linesIn(
    [from.y, to.y, (from.y + to.y) / 2, ...walls.flatMap(({ top, bottom }) => [top, bottom])],
    area.top,
    area.bottom,
  );
  const columns = xs.length;
  const crossings = columns * ys.length;
  if (crossings > MAX_CROSSINGS) return { open: true };

  // Whether the stretch from a crossing to the next one on its right, and to the one below, goes through a wall.
  const closedRight = new Uint8Array(crossings);
  const closedDown = new Uint8Array(crossings);
  for (const { left, top, right, bottom } of walls) {
    const firstColumn = firstAfter(xs, left, false);
    const lastColumn = firstAfter(xs, right, true);
    const firstRow = firstAfter(ys, top, false);
    const lastRow = firstAfter(ys, bottom, true);
    for (let row = Math.max(0, firstRow - 1); row < lastRow; row++) {
      for (let column = Math.max(0, firstColumn - 1); column < lastColumn; column++) {
        if (row >= firstRow) closedRight[row * columns + column] = 1;
        if (column >= firstColumn) closedDown[row * columns + column] = 1;
      }
    }
  }

  const crossingOf = ({ x, y }: Point): number => firstAfter(ys, y, true) * columns + firstAfter(xs, x, true);
  const pointOf = (crossing: number): Point => ({
    x: xs[crossing % columns] ?? 0,
    y: ys[Math.floor(crossing / columns)] ?? 0,
  });
  const isAtBorder = (crossing: number): boolean => {
    const column = crossing % columns;
    return column === 0 || column === columns - 1 || crossing < columns || crossing >= crossings - columns;
  };
  /** The neighbour in a direction, or -1. */
  const neighbour = (crossing: number, { x, y }: Point): number => {
    const column = crossing % columns;
    if (x > 0) return column < columns - 1 && !closedRight[crossing] ? crossing + 1 : -1;
    if (x < 0) return column > 0 && !closedRight[crossing - 1] ? crossing - 1 : -1;
    if (y > 0) return crossing < crossings - columns && !closedDown[crossing] ? crossing + columns : -1;
    return crossing >= columns && !closedDown[crossing - columns] ? crossing - columns : -1;
  };

  const start = crossingOf(from);
  const goal = crossingOf(to);
  // A state is a crossing and whether the line has come to it sideways or up and down.
  const axisOf = (direction: Point): number => (direction.x === 0 ? 1 : 0);
  const costs = new Float64Array(2 * crossings).fill(Infinity);
  const origins = new Int32Array(2 * crossings).fill(-1);
  /** How many corners there are at least from a crossing to the goal, after coming to it in a direction. */
  const bendsFrom = (at: Point, axis: number): number => {
    const isAligned = axis === 0 ? at.y === to.y : at.x === to.x;
    if (isAligned) return axis === axisOf(into) ? 0 : 1;
    return axis === axisOf(into) ? 2 : 1;
  };
  const queue = new Queue();
  const first = 2 * start + axisOf(out);
  let reachesBorder = false;
  costs[first] = 0;
  queue.push(first, 0);
  for (let state = queue.pop(); state !== undefined; state = queue.pop()) {
    const crossing = state >> 1;
    if (crossing === goal) return { line: trace(state, origins, pointOf), open: true };
    reachesBorder ||= isAtBorder(crossing);
    const here = pointOf(crossing);
    const cost = costs[state] ?? Infinity;
    for (const direction of DIRECTIONS) {
      if (state === first && direction.x === -out.x && direction.y === -out.y) continue;
      const next = neighbour(crossing, direction);
      if (next < 0 || (next === goal && direction.x === -into.x && direction.y === -into.y)) continue;
      const axis = axisOf(direction);
      const there = pointOf(next);
      const length = Math.abs(there.x - here.x) + Math.abs(there.y - here.y);
      const reached = cost + length + (axis === (state & 1) ? 0 : BEND);
      const id = 2 * next + axis;
      if (reached >= (costs[id] ?? Infinity)) continue;
      costs[id] = reached;
      origins[id] = state;
      const rest = Math.abs(to.x - there.x) + Math.abs(to.y - there.y) + bendsFrom(there, axis) * BEND;
      queue.push(id, reached + rest);
    }
  }
  return { open: reachesBorder && canReachBorder(goal, neighbour, isAtBorder) };
}

const DIRECTIONS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function trace(goal: number, origins: Int32Array, pointOf: (crossing: number) => Point): Point[] {
  const line: Point[] = [];
  for (let state = goal; state >= 0; state = origins[state] ?? -1) line.unshift(pointOf(state >> 1));
  return line;
}

function canReachBorder(
  start: number,
  neighbour: (crossing: number, direction: Point) => number,
  isAtBorder: (crossing: number) => boolean,
): boolean {
  const seen = new Set([start]);
  // A set yields what is added to it during the loop.
  for (const crossing of seen) {
    if (isAtBorder(crossing)) return true;
    for (const direction of DIRECTIONS) {
      const next = neighbour(crossing, direction);
      if (next >= 0) seen.add(next);
    }
  }
  return false;
}
