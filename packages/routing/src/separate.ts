import { GridIndex, type EdgeEndpoints, type Rect } from '@wireloom/kernel';
import type { RouteObstacle } from './edge-router';
import { cornersOf, lineThrough, rectAround, sidesOf, sourceOf, targetOf, type Point } from './shapes';

/** The way of an edge as its router has found it. */
export interface Line {
  readonly id: string;
  readonly ends: Readonly<EdgeEndpoints>;
  readonly corners: readonly Point[];
  /** The nodes near it. */
  readonly obstacles: readonly RouteObstacle[];
}

/** A horizontal or a vertical stretch of a line. `at` is its place across, `low` and `high` say how far it goes. */
interface Stretch {
  readonly id: string;
  readonly line: Line;
  /** Its place in the line. */
  readonly index: number;
  readonly vertical: boolean;
  /** Where the router has put it. */
  readonly wish: number;
  /** Whether it touches a handle and has to stay. */
  readonly fixed: boolean;
  /** Whether it goes straight on from such a stretch, so that moving it needs two more corners. */
  readonly straightOn: boolean;
  /** To which side the line turns at its low and at its high end: -1, 1, or 0 when it does not. */
  readonly turns: readonly number[];
  /** How far it went at first. `low` and `high` of a horizontal one follow the vertical ones at its ends. */
  readonly span: readonly number[];
  low: number;
  high: number;
  at: number;
  /** The stretches so close that the two have to keep a distance, or could come into each other's way. */
  readonly near: Set<Stretch>;
  /** The space between the nodes. */
  from: number;
  to: number;
  /** The highest place that leaves enough space for the ones above. */
  highest: number;
  /** How many are side by side below it. */
  lane: number;
}

/** The corner between two stretches, or the place where a straight run may be shifted. */
const isStraightOn = (a: Stretch | undefined, b: Stretch | undefined): boolean => a?.vertical === b?.vertical;

/** What stays free between a stretch that is shifted and a node, so that a round corner does not touch it. */
export const SPACE = 2;

/** How far a stretch may be shifted at most, to each side. */
export const reachOf = (gap: number): number => 2 * gap;

/** The points of a line with its ends, and with a stub at each end where the first or last stretch is long enough. */
function pointsOf({ ends, corners }: Line, gap: number): Point[] | undefined {
  const points = lineThrough(ends, corners);
  if (
    points.some((point, index) => index > 0 && point.x !== points[index - 1]?.x && point.y !== points[index - 1]?.y)
  ) {
    // Another router may draw slanting lines. They stay as they are.
    return undefined;
  }
  const stub = reachOf(gap);
  const withStub = (list: Point[], needed: number): Point[] => {
    const [end, next] = list;
    if (!end || !next || Math.abs(next.x - end.x) + Math.abs(next.y - end.y) < needed) return list;
    const cut = { x: end.x + Math.sign(next.x - end.x) * stub, y: end.y + Math.sign(next.y - end.y) * stub };
    return [end, cut, ...list.slice(1)];
  };
  // What is left of the stretch has to stay longer than it can lose when its other end is shifted.
  const needed = 2 * stub + gap;
  const straight = points.length === 2;
  return withStub(withStub(points, straight ? needed + stub : needed).reverse(), needed).reverse();
}

function stretchesOf(line: Line, gap: number): Stretch[] {
  const points = pointsOf(line, gap) ?? [];
  const pairs = points.slice(1).map((to, index) => {
    const from = points[index] ?? to;
    return { from, to, vertical: from.x === to.x && from.y !== to.y };
  });
  return pairs.map(({ from, to, vertical }, index): Stretch => {
    const [before, after] = [pairs[index - 1], pairs[index + 1]];
    const [across, along] = vertical ? (['x', 'y'] as const) : (['y', 'x'] as const);
    const wish = from[across];
    const turns = [Math.sign((before?.from ?? from)[across] - wish), Math.sign((after?.to ?? to)[across] - wish)];
    const span = [from[along], to[along]];
    if (from[along] > to[along]) for (const list of [turns, span]) list.reverse();
    const [low = 0, high = 0] = span;
    return {
      id: `${String(index)} ${line.id}`,
      line,
      index,
      vertical,
      wish,
      fixed: !before || !after,
      straightOn:
        (index === 1 && before?.vertical === vertical) || (index === pairs.length - 2 && after?.vertical === vertical),
      turns,
      span,
      low,
      high,
      at: wish,
      near: new Set(),
      from: wish,
      to: wish,
      highest: wish,
      lane: 0,
    };
  });
}

/** A point at a place across a stretch and along it. */
const pointAt = ({ vertical }: Stretch, across: number, along: number): Point =>
  vertical ? { x: across, y: along } : { x: along, y: across };

/** The rectangle around a stretch, larger by `by` on each side. */
const areaOf = (stretch: Stretch, by: number): Rect =>
  rectAround([pointAt(stretch, stretch.wish, stretch.low), pointAt(stretch, stretch.wish, stretch.high)], by);

const overlap = (a: Stretch, b: Stretch): number => Math.min(a.high, b.high) - Math.max(a.low, b.low);

/** The range a stretch can be shifted in without touching a node. */
function roomOf(stretch: Stretch, stretches: readonly Stretch[], gap: number): [from: number, to: number] {
  const { wish, line, index, vertical } = stretch;
  if (stretch.fixed) return [wish, wish];
  const reach = reachOf(gap);
  let [from, to] = [wish - reach, wish + reach];
  // The corners at its ends move with the neighbours.
  const [low, high] = [stretch.low - reach, stretch.high + reach];
  for (const obstacle of line.obstacles) {
    const { left, top, right, bottom } = sidesOf(obstacle);
    const [nearSide, farSide] = vertical ? [left, right] : [top, bottom];
    const [start, end] = vertical ? [top, bottom] : [left, right];
    if (start >= high || end <= low) continue;
    if (nearSide >= wish) to = Math.min(to, Math.max(wish, nearSide - SPACE));
    else if (farSide <= wish) from = Math.max(from, Math.min(wish, farSide + SPACE));
  }
  // The stretch at a handle keeps its direction.
  for (const [end, handle] of [
    [stretches[index - 1], sourceOf(line.ends)],
    [stretches[index + 1], targetOf(line.ends)],
  ] as const) {
    if (!end?.fixed || isStraightOn(end, stretch)) continue;
    const place = vertical ? handle.x : handle.y;
    if (wish > place) from = Math.max(from, Math.min(wish, place + 1));
    else if (wish < place) to = Math.min(to, Math.max(wish, place - 1));
  }
  return [from, to];
}

/** How often two stretches side by side cross where their lines turn, when `a` has the smaller place. */
function crossings(a: Stretch, b: Stretch): number {
  /** The ends at which the first one turns to the side of the second one. */
  const endsTowards = (one: Stretch, side: number): number[] =>
    [one.low, one.high].filter((_, index) => one.turns[index] === side);
  const within = (ends: readonly number[], { low, high }: Stretch): number =>
    ends.filter((end) => end > low && end < high).length;
  const [up, down] = [endsTowards(a, 1), endsTowards(b, -1)];
  // Two that turn towards each other at the same place would meet there.
  return within(up, b) + within(down, a) + up.filter((end) => down.includes(end)).length;
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const byPlace = (a: Stretch, b: Stretch): number =>
  a.wish - b.wish || a.low - b.low || a.high - b.high || byText(a.line.id, b.line.id) || a.index - b.index;

/** Stretches that hang together from neighbour to neighbour, as far as these are less than `distance` apart. */
function clustersOf(stretches: Iterable<Stretch>, distance = Infinity): Stretch[][] {
  const seen = new Set<Stretch>();
  return [...stretches].flatMap((stretch) => {
    if (seen.has(stretch)) return [];
    const cluster = new Set([stretch]);
    // A set yields what is added to it during the loop.
    for (const one of cluster) {
      seen.add(one);
      for (const two of one.near) if (Math.abs(two.wish - one.wish) < distance) cluster.add(two);
    }
    return [[...cluster].sort(byPlace)];
  });
}

/**
 * The order side by side of stretches on the same line: the one with the fewest crossings, as far as comparing each
 * two of them can tell.
 */
function inOrder(group: readonly Stretch[]): Stretch[] {
  const scores = new Map(
    group.map((one) => [
      one,
      group.reduce(
        (sum, two) => (overlap(one, two) > 0 && one !== two ? sum + crossings(one, two) - crossings(two, one) : sum),
        0,
      ),
    ]),
  );
  const sorted = [...group].sort((a, b) => (scores.get(a) ?? 0) - (scores.get(b) ?? 0) || byPlace(a, b));
  // The ones that stay are together: nothing fits between two on the same place.
  const fixed = sorted.filter((stretch) => stretch.fixed).sort(byPlace);
  const middle = sorted.findIndex((stretch) => stretch === fixed[Math.floor(fixed.length / 2)]);
  if (fixed.length < 2) return sorted;
  const isFree = (stretch: Stretch): boolean => !stretch.fixed;
  return [...sorted.slice(0, middle).filter(isFree), ...fixed, ...sorted.slice(middle).filter(isFree)];
}

/** Puts the stretches of a cluster side by side, as near to where they were as the space between the nodes allows. */
function spread(groups: readonly (readonly Stretch[])[], gap: number): void {
  const known = new Set<Stretch>();
  /** Each stretch with its neighbours on the lower side. */
  const ordered = groups.flat().map((stretch) => {
    const below = [...stretch.near].filter((other) => known.has(other));
    known.add(stretch);
    return [stretch, below] as const;
  });
  /** Finds the highest place of each when all keep a distance, and whether there is enough space for that. */
  const fits = (distance: number): boolean => {
    for (const [stretch] of ordered) stretch.highest = stretch.to;
    for (const [stretch, below] of [...ordered].reverse()) {
      for (const other of below) other.highest = Math.min(other.highest, stretch.highest - distance);
    }
    return ordered.every(([stretch, below]) => {
      stretch.at = Math.max(stretch.from, ...below.map(({ at }) => at + distance));
      return stretch.at <= stretch.highest + 1e-6;
    });
  };
  let distance = gap;
  // Where there is not enough space they move closer together.
  while (!fits(distance) && distance > gap / 32) distance /= 2;

  for (const [stretch, below] of ordered) {
    // The ones further away have a place of their own.
    stretch.lane = Math.max(0, ...below.map(({ lane, wish }) => (stretch.wish - wish < gap ? lane + 1 : 0)));
  }
  const firstLanes = new Map(groups.flatMap((group) => group.map((stretch) => [stretch, firstLane(group, distance)])));
  for (const [stretch, below] of ordered) {
    const { from, to, highest, lane } = stretch;
    const wish = (firstLanes.get(stretch) ?? 0) + lane * distance;
    const place = Math.min(Math.max(wish, ...below.map(({ at }) => at + distance)), highest);
    stretch.at = Math.min(Math.max(place, from), to);
  }
}

/** Where the first lane of a group is, so that the group is around the place its stretches have in common. */
function firstLane(group: readonly Stretch[], distance: number): number {
  const placeFor = ({ wish, lane }: Stretch): number => wish - lane * distance;
  // One that is straight stays straight, so that only the others get more corners.
  const straight = group.filter(({ fixed }) => fixed);
  const kept = straight.length > 0 ? straight : group.filter(({ straightOn }) => straightOn);
  const anchor = kept[Math.floor(kept.length / 2)];
  return anchor ? placeFor(anchor) : group.reduce((sum, stretch) => sum + placeFor(stretch), 0) / group.length;
}

/** The corners of a line after its stretches have been placed. */
function cornersAfter(stretches: readonly Stretch[]): readonly Point[] {
  const line = stretches[0]?.line;
  if (!line) return [];
  const points: Point[] = [];
  for (const [index, one] of stretches.entries()) {
    const two = stretches[index + 1];
    if (!two) break;
    if (isStraightOn(one, two)) {
      // Both ends of the short stretch across.
      const along = one.low === two.high ? one.low : one.high;
      points.push(pointAt(one, one.at, along), pointAt(one, two.at, along));
    } else {
      points.push(pointAt(one, one.at, two.at));
    }
  }
  return cornersOf(lineThrough(line.ends, points));
}

/**
 * Draws lines apart that run along the same line. A stretch is shifted by twice the gap at most, and never into a
 * node. The stretches at the handles stay, so edges that share a handle leave it together.
 *
 * First the vertical stretches get their places, then the horizontal ones between them. The result depends on the
 * lines and not on the order in which they come. Only the stretches that hang together with a change are placed again.
 */
export class Lanes {
  private readonly lines = new Map<string, readonly Stretch[]>();
  /** The stretches by place, and the ones that have to be placed: first the horizontal ones, then the vertical ones. */
  private readonly indexes = [new GridIndex<Stretch>(), new GridIndex<Stretch>()] as const;
  private readonly due = [new Set<Stretch>(), new Set<Stretch>()] as const;
  /** The lines with other stretches than the last time. */
  private readonly changed = new Set<string>();

  /** @param gap - the distance between two lines */
  constructor(private readonly gap: number) {}

  /** Writes a line, or takes it out. */
  set(id: string, line: Line | undefined): void {
    for (const stretch of this.lines.get(id) ?? []) this.take(stretch);
    const stretches = line ? stretchesOf(line, this.gap) : [];
    this.lines.set(id, stretches);
    this.changed.add(id);
    for (const stretch of stretches) this.put(stretch, stretches);
    if (line) return;
    this.lines.delete(id);
    this.changed.delete(id);
  }

  /**
   * Places what has changed.
   *
   * @returns the lines that may have other corners than before, with these corners; nothing for one that has the
   *   corners it was given
   */
  settle(): Map<string, readonly Point[] | undefined> {
    const moved = new Set(this.changed);
    this.changed.clear();
    this.place(1, moved);
    for (const id of moved) {
      const own = this.lines.get(id) ?? [];
      for (const [index, stretch] of own.entries()) {
        if (stretch.vertical) continue;
        // An end at a vertical stretch goes where that has gone.
        const ends = stretch.span.map(
          (end) => [own[index - 1], own[index + 1]].find((other) => other?.vertical && other.wish === end)?.at ?? end,
        );
        const [low, high] = [Math.min(...ends), Math.max(...ends)];
        if (low === stretch.low && high === stretch.high) continue;
        this.take(stretch);
        stretch.low = low;
        stretch.high = high;
        this.put(stretch, own);
      }
    }
    this.place(0, moved);
    return new Map(
      Array.from(moved, (id) => {
        const own = this.lines.get(id) ?? [];
        return [id, own.some(({ at, wish }) => at !== wish) ? cornersAfter(own) : undefined];
      }),
    );
  }

  private take(stretch: Stretch): void {
    const axis = axisOf(stretch);
    this.indexes[axis].remove(stretch.id);
    this.due[axis].delete(stretch);
    for (const other of stretch.near) {
      other.near.delete(stretch);
      this.due[axis].add(other);
    }
    stretch.near.clear();
  }

  private put(stretch: Stretch, own: readonly Stretch[]): void {
    const { gap } = this;
    const axis = axisOf(stretch);
    const reach = 2 * reachOf(gap) + gap;
    [stretch.from, stretch.to] = roomOf(stretch, own, gap);
    for (const { value: other } of this.indexes[axis].search(areaOf(stretch, reach), true)) {
      if (other.line === stretch.line || (other.fixed && stretch.fixed)) continue;
      // Two vertical stretches that end close to each other may meet when the horizontal ones are shifted.
      const least = stretch.vertical && !stretch.fixed && !other.fixed ? -gap : 0;
      if (Math.abs(other.wish - stretch.wish) >= reach || overlap(stretch, other) <= least) continue;
      stretch.near.add(other);
      other.near.add(stretch);
    }
    this.indexes[axis].update({ id: stretch.id, rect: areaOf(stretch, 1), value: stretch });
    this.due[axis].add(stretch);
  }

  /** Gives the stretches of one direction their places, and says which lines that has moved. */
  private place(axis: 0 | 1, moved: Set<string>): void {
    for (const cluster of clustersOf(this.due[axis])) {
      const before = cluster.map(({ at }) => at);
      if (cluster.length > 1) spread(clustersOf(cluster, this.gap).map(inOrder), this.gap);
      else for (const stretch of cluster) stretch.at = stretch.wish;
      for (const [index, { at, line }] of cluster.entries()) if (at !== before[index]) moved.add(line.id);
    }
    this.due[axis].clear();
  }
}

const axisOf = ({ vertical }: Stretch): 0 | 1 => (vertical ? 1 : 0);
