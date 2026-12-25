/* eslint-disable @typescript-eslint/no-non-null-assertion --
   The queue and the binary search read only what they have written. A default for each of these reads would be code
   that never runs, in the innermost loops of the router. Where a read can miss, there is a default. */
import type { Exits, Point, Sides } from './shapes';

/** What a corner costs, as the length of a detour that is as bad. */
const BEND = 50;
/** More crossings than this are not searched: it would take longer than a frame. */
const MAX_CROSSINGS = 250_000;
/**
 * The memory of a search with more states than this is not kept: 13 bytes for each and about 8 for the queue, so that
 * a page holds less than 2 MB. It is enough for a hundred nodes in the area of an edge. More of them are rare, and get
 * memory of their own.
 */
const MAX_KEPT = 80_000;

/** What a search has found out. */
export interface SearchResult {
  /** The line from one exit to the other, if there is one. */
  readonly line?: readonly Point[];
  /** Whether both ends reach the border of the area, so that there may be a way outside of it. */
  readonly open: boolean;
}

/** States by their cost, the cheapest first and of equal ones the one that came last, which is closer to the goal. */
class Queue {
  // A heap in three lists of numbers, so that an entry is no object that has to be made and collected.
  private costs = new Float64Array(256);
  private orders = new Uint32Array(256);
  private states = new Uint32Array(256);
  private size = 0;
  private count = 0;

  clear(): void {
    this.size = 0;
    this.count = 0;
  }

  push(state: number, cost: number): void {
    if (this.size === this.costs.length) this.grow();
    const { costs, orders, states } = this;
    let at = this.size++;
    while (at > 0) {
      const above = (at - 1) >> 1;
      // Of equal ones the new one goes first.
      if (costs[above]! < cost) break;
      costs[at] = costs[above]!;
      orders[at] = orders[above]!;
      states[at] = states[above]!;
      at = above;
    }
    costs[at] = cost;
    orders[at] = this.count++;
    states[at] = state;
  }

  /** Takes the first state out. Without one it is -1. */
  pop(): number {
    if (this.size === 0) return -1;
    const { costs, orders, states } = this;
    const first = states[0]!;
    const last = --this.size;
    const cost = costs[last]!;
    const order = orders[last]!;
    let at = 0;
    for (let next = 1; next < last; next = 2 * at + 1) {
      if (next + 1 < last && this.isBefore(next + 1, costs[next]!, orders[next]!)) next++;
      if (!this.isBefore(next, cost, order)) break;
      costs[at] = costs[next]!;
      orders[at] = orders[next]!;
      states[at] = states[next]!;
      at = next;
    }
    costs[at] = cost;
    orders[at] = order;
    states[at] = states[last]!;
    return first;
  }

  private isBefore(at: number, cost: number, order: number): boolean {
    return this.costs[at]! < cost || (this.costs[at] === cost && this.orders[at]! > order);
  }

  private grow(): void {
    const { costs, orders, states } = this;
    this.costs = new Float64Array(2 * this.size);
    this.orders = new Uint32Array(2 * this.size);
    this.states = new Uint32Array(2 * this.size);
    this.costs.set(costs);
    this.orders.set(orders);
    this.states.set(states);
  }
}

/**
 * What a search writes to, with a place for each state. A state is a crossing and whether the line has come to it
 * sideways or up and down: `2 * crossing`, and one more for up and down.
 */
class Memory {
  /** What it costs to come to a state, as far as is known. */
  readonly costs: Float64Array;
  /** The state before it. */
  readonly origins: Int32Array;
  /** Whether the stretch from a crossing to the next one on its right, or to the one below, goes through a wall. */
  readonly closed: Uint8Array;
  readonly queue = new Queue();

  constructor(size: number) {
    this.costs = new Float64Array(size);
    this.origins = new Int32Array(size);
    this.closed = new Uint8Array(size);
  }
}

/** The memory of the last search. While a search has it, there is none here. */
let spare: Memory | undefined;

/** The numbers in a range, sorted and each once. */
const linesIn = (values: readonly number[], from: number, to: number): Float64Array =>
  Float64Array.from([...new Set([from, ...values, to])].filter((value) => value >= from && value <= to)).sort();

/** The first index whose value is greater than `value`, or not less than it. */
function firstAfter(lines: Float64Array, value: number, orEqual: boolean): number {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    const found = lines[middle]!;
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
export function searchLine(exits: Exits, walls: readonly Sides[], area: Sides): SearchResult {
  const { from, to } = exits;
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
  const crossings = xs.length * ys.length;
  if (crossings > MAX_CROSSINGS) return { open: true };

  const size = 2 * crossings;
  const memory = spare && spare.costs.length >= size ? spare : new Memory(size);
  spare = undefined;
  const result = searchGrid(exits, walls, xs, ys, memory);
  if (size <= MAX_KEPT) spare = memory;
  return result;
}

/** Right, left, down and up as 0 to 3. Half of it is the axis, and `^ 1` makes it the way back. */
const directionOf = ({ x, y }: Point): number => (y === 0 ? 1 - x : 5 - y) / 2;

function searchGrid(
  { from, to, out, into }: Exits,
  walls: readonly Sides[],
  xs: Float64Array,
  ys: Float64Array,
  memory: Memory,
): SearchResult {
  const { queue } = memory;
  const columns = xs.length;
  const crossings = columns * ys.length;
  // The lists end where the grid does. An end outside of the area is beyond that, and must not find what an earlier
  // search has left there.
  const costs = memory.costs.subarray(0, 2 * crossings).fill(Infinity);
  const origins = memory.origins.subarray(0, 2 * crossings).fill(-1);
  const closed = memory.closed.subarray(0, 2 * crossings).fill(0);
  for (const { left, top, right, bottom } of walls) {
    const firstColumn = firstAfter(xs, left, false);
    const lastColumn = firstAfter(xs, right, true);
    const firstRow = firstAfter(ys, top, false);
    const lastRow = firstAfter(ys, bottom, true);
    for (let row = Math.max(0, firstRow - 1); row < lastRow; row++) {
      for (let column = Math.max(0, firstColumn - 1); column < lastColumn; column++) {
        const at = 2 * (row * columns + column);
        if (row >= firstRow) closed[at] = 1;
        if (column >= firstColumn) closed[at + 1] = 1;
      }
    }
  }

  const crossingOf = ({ x, y }: Point): number => firstAfter(ys, y, true) * columns + firstAfter(xs, x, true);
  const xOf = (crossing: number): number => xs[crossing % columns] ?? 0;
  const yOf = (crossing: number): number => ys[Math.floor(crossing / columns)] ?? 0;
  const isAtBorder = (crossing: number): boolean => {
    const column = crossing % columns;
    return column === 0 || column === columns - 1 || crossing < columns || crossing >= crossings - columns;
  };
  /** The neighbour in a direction, or -1. */
  const neighbour = (crossing: number, direction: number): number => {
    const column = crossing % columns;
    if (direction === 0) return column < columns - 1 && !closed[2 * crossing] ? crossing + 1 : -1;
    if (direction === 1) return column > 0 && !closed[2 * crossing - 2] ? crossing - 1 : -1;
    if (direction === 2) return crossing < crossings - columns && !closed[2 * crossing + 1] ? crossing + columns : -1;
    return crossing >= columns && !closed[2 * (crossing - columns) + 1] ? crossing - columns : -1;
  };

  const start = crossingOf(from);
  const goal = crossingOf(to);
  const leaving = directionOf(out);
  const entering = directionOf(into);
  const first = 2 * start + (leaving >> 1);
  let reachesBorder = false;
  costs[first] = 0;
  queue.clear();
  queue.push(first, 0);
  for (let state = queue.pop(); state >= 0; state = queue.pop()) {
    const crossing = state >> 1;
    if (crossing === goal) {
      const line: Point[] = [];
      for (let at = state; at >= 0; at = origins[at] ?? -1) line.push({ x: xOf(at >> 1), y: yOf(at >> 1) });
      return { line: line.reverse(), open: true };
    }
    reachesBorder ||= isAtBorder(crossing);
    const x = xOf(crossing);
    const y = yOf(crossing);
    const cost = costs[state] ?? Infinity;
    for (let direction = 0; direction < 4; direction++) {
      if (state === first && direction === (leaving ^ 1)) continue;
      const next = neighbour(crossing, direction);
      if (next < 0 || (next === goal && direction === (entering ^ 1))) continue;
      const axis = direction >> 1;
      const nextX = xOf(next);
      const nextY = yOf(next);
      const length = Math.abs(nextX - x) + Math.abs(nextY - y);
      const reached = cost + length + (axis === (state & 1) ? 0 : BEND);
      const id = 2 * next + axis;
      if (reached >= (costs[id] ?? Infinity)) continue;
      costs[id] = reached;
      origins[id] = state;
      // How many corners there are at least from there to the goal.
      const isAligned = axis === 0 ? nextY === to.y : nextX === to.x;
      const bends = axis !== entering >> 1 ? 1 : isAligned ? 0 : 2;
      queue.push(id, reached + (Math.abs(to.x - nextX) + Math.abs(to.y - nextY) + bends * BEND));
    }
  }
  return { open: reachesBorder && canReachBorder(goal, neighbour, isAtBorder) };
}

function canReachBorder(
  start: number,
  neighbour: (crossing: number, direction: number) => number,
  isAtBorder: (crossing: number) => boolean,
): boolean {
  const seen = new Set([start]);
  // A set yields what is added to it during the loop.
  for (const crossing of seen) {
    if (isAtBorder(crossing)) return true;
    for (let direction = 0; direction < 4; direction++) {
      const next = neighbour(crossing, direction);
      if (next >= 0) seen.add(next);
    }
  }
  return false;
}
