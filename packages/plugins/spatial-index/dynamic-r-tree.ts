import type { Box, SpatialEntry, SpatialIndex } from '@wireloom/kernel';
import { boxAround, boxesFor, meetsAt, read, write, type Boxes } from './boxes';
import { EntryIndex, type Item } from './entry-index';
import { alongHilbertCurve } from './hilbert';

/** The most children of a branch. */
const MOST = 16;
/** The fewest children of each half when a branch is divided. */
const FEWEST = 6;
/** The children of a branch that was made together with all others. The rest is room for new ones. */
const FILL = 11;

/** A part of the tree. A branch has the boxes of its children, but not its own: that is in the one above. */
interface Branch<T> {
  parent: Branch<T> | undefined;
  /** Items on the lowest level, branches above. Never empty, except in the root. */
  readonly children: Child<T>[];
  /** The box of each child, with room for one more than a branch may keep. */
  readonly boxes: Boxes;
  readonly isLowest: boolean;
}

interface TreeItem<T> extends Item<T> {
  parent: Branch<T> | undefined;
}

type Child<T> = Branch<T> | TreeItem<T>;

const isBranch = <T>(child: Child<T>): child is Branch<T> => 'children' in child;

const boxOf = <T>(child: Child<T>): Readonly<Box> =>
  isBranch(child) ? boxAround(child.boxes, 0, child.children.length) : child;

function append<T>(branch: Branch<T>, child: Child<T>): void {
  child.parent = branch;
  write(branch.boxes, branch.children.length, boxOf(child));
  branch.children.push(child);
}

function branchOf<T>(children: readonly Child<T>[], isLowest: boolean): Branch<T> {
  const branch: Branch<T> = { parent: undefined, children: [], boxes: boxesFor(MOST + 1), isLowest };
  for (const child of children) append(branch, child);
  return branch;
}

/** Writes the box of a branch into the ones above it, as far up as something changes. */
function fit<T>(from: Branch<T>): void {
  let branch = from;
  while (branch.parent) {
    if (!write(branch.parent.boxes, branch.parent.children.indexOf(branch), boxOf(branch))) return;
    branch = branch.parent;
  }
}

/** Takes a child out of a branch. The last one takes its place. */
function detach<T>({ children, boxes }: Branch<T>, child: Child<T>): void {
  const index = children.indexOf(child);
  const last = children.pop();
  if (last === undefined || last === child) return;
  children[index] = last;
  boxes.copyWithin(index * 4, children.length * 4, (children.length + 1) * 4);
}

/** Which box has to grow least to take in another one. Of several it is the smallest. */
function roomiest(boxes: Boxes, count: number, box: Readonly<Box>): number {
  // It stays the first one when no comparison is true, as with numbers too large for an area.
  let best = 0;
  let leastGrowth = Infinity;
  let leastArea = Infinity;
  for (let index = 0; index < count; index++) {
    const x = read(boxes, index * 4);
    const y = read(boxes, index * 4 + 1);
    const x2 = read(boxes, index * 4 + 2);
    const y2 = read(boxes, index * 4 + 3);
    const area = (x2 - x) * (y2 - y);
    const growth = (Math.max(x2, box.x2) - Math.min(x, box.x)) * (Math.max(y2, box.y2) - Math.min(y, box.y)) - area;
    if (growth < leastGrowth || (growth === leastGrowth && area < leastArea)) {
      best = index;
      leastGrowth = growth;
      leastArea = area;
    }
  }
  return best;
}

const areaOf = ({ x, y, x2, y2 }: Readonly<Box>): number => (x2 - x) * (y2 - y);
const sharedArea = (one: Readonly<Box>, other: Readonly<Box>): number =>
  Math.max(0, Math.min(one.x2, other.x2) - Math.max(one.x, other.x)) *
  Math.max(0, Math.min(one.y2, other.y2) - Math.max(one.y, other.y));

/** Divides the children of a full branch into two branches that share as little area as possible, and are small. */
function divide<T>({ children, isLowest }: Branch<T>): readonly [Branch<T>, Branch<T>] {
  const boxes = new Map(children.map((child) => [child, boxOf(child)]));
  const by = (middle: (box: Readonly<Box>) => number): Branch<T> => {
    const key = new Map(Array.from(boxes, ([child, box]) => [child, middle(box)]));
    return branchOf(
      [...children].sort((a, b) => (key.get(a) ?? 0) - (key.get(b) ?? 0)),
      isLowest,
    );
  };
  const orders = [by(({ x, x2 }) => x / 2 + x2 / 2), by(({ y, y2 }) => y / 2 + y2 / 2)];
  let best = { shared: Infinity, area: Infinity, children: children.slice(), size: FEWEST };
  for (const sorted of orders) {
    for (let size = FEWEST; size <= children.length - FEWEST; size++) {
      const one = boxAround(sorted.boxes, 0, size);
      const other = boxAround(sorted.boxes, size, children.length);
      const shared = sharedArea(one, other);
      const area = areaOf(one) + areaOf(other);
      if (shared < best.shared || (shared === best.shared && area < best.area)) {
        best = { shared, area, children: sorted.children, size };
      }
    }
  }
  return [branchOf(best.children.slice(0, best.size), isLowest), branchOf(best.children.slice(best.size), isLowest)];
}

/** An R-tree that is changed in place: a branch that is full is divided, one that is empty goes. */
export class DynamicRTree<T> extends EntryIndex<T, TreeItem<T>> {
  private root = branchOf<T>([], true);
  /** How many items there were at the last query. */
  private known = 0;
  /** How many have come or have left their branch since. */
  private added = 0;
  /** Whether there are so many of them that the next query makes a new tree. Until then this one is left alone. */
  private isStale = false;

  protected override create(entry: SpatialEntry<T>, order: number): TreeItem<T> {
    return { entry, order, isPlaced: false, x: 0, y: 0, x2: 0, y2: 0, area: 0, parent: undefined };
  }

  protected override place(item: TreeItem<T>): void {
    if (this.isStale) return;
    // A tree made at once is much cheaper than one item after the other, and it is better.
    this.isStale = ++this.added > 32 + this.known / 4;
    if (!this.isStale) this.add(item);
  }

  protected override displace(item: TreeItem<T>): void {
    let { parent } = item;
    if (this.isStale || !parent) return;
    detach(parent, item);
    while (parent.children.length === 0 && parent.parent) {
      detach(parent.parent, parent);
      parent = parent.parent;
    }
    // The tree may still be high when its last item goes.
    if (parent.children.length === 0) this.root = branchOf<T>([], true);
    else fit(parent);
  }

  protected override move(item: TreeItem<T>): void {
    const { parent } = item;
    if (this.isStale || !parent) return;
    const { x, y, x2, y2 } = boxOf(parent);
    if (item.x >= x && item.y >= y && item.x2 <= x2 && item.y2 <= y2) {
      write(parent.boxes, parent.children.indexOf(item), item);
      fit(parent);
      return;
    }
    this.displace(item);
    this.place(item);
  }

  protected override reset(): void {
    this.root = branchOf<T>([], true);
    this.known = 0;
    this.added = 0;
    this.isStale = false;
  }

  protected override visit(area: Readonly<Box>, found: (item: TreeItem<T>) => void): void {
    if (this.isStale) this.build();
    this.known = this.items.size;
    this.added = 0;
    this.descend(this.root, area, found);
  }

  /** Looks at the boxes of a branch, and below the ones that meet the area. */
  protected descend(branch: Branch<T>, area: Readonly<Box>, found: (item: TreeItem<T>) => void): void {
    branch.children.forEach((child, index) => {
      if (!meetsAt(branch.boxes, index, area)) return;
      if (isBranch(child)) this.descend(child, area, found);
      else found(child);
    });
  }

  private add(item: TreeItem<T>): void {
    let branch = this.root;
    while (!branch.isLowest) {
      branch = branch.children[roomiest(branch.boxes, branch.children.length, item)] as Branch<T>;
    }
    append(branch, item);
    while (branch.children.length > MOST) {
      const { parent } = branch;
      const [one, other] = divide(branch);
      if (!parent) {
        this.root = branchOf([one, other], false);
        return;
      }
      detach(parent, branch);
      append(parent, one);
      append(parent, other);
      branch = parent;
    }
    fit(branch);
  }

  private build(): void {
    const placed: TreeItem<T>[] = [];
    for (const item of this.items.values()) if (item.isPlaced) placed.push(item);
    this.reset();
    let children: readonly Child<T>[] = alongHilbertCurve(placed);
    for (let isLowest = true; children.length > MOST || isLowest; isLowest = false) {
      const branches: Branch<T>[] = [];
      for (let at = 0; at < children.length; at += FILL) {
        branches.push(branchOf(children.slice(at, at + FILL), isLowest));
      }
      children = branches;
    }
    if (children.length > 0) this.root = branchOf(children, false);
  }
}

/**
 * An R-tree that changes with the graph, for a layout with crowded and empty parts in which nodes and edges come
 * and go. It has no cells, so it does not matter how far apart things are, and it takes them in one by one, without
 * a pause.
 *
 * @returns an empty index
 * @example
 * ```ts
 * providers: [provideWireloom(withSpatialIndex(dynamicRTree))]
 * ```
 */
export function dynamicRTree<Value>(): SpatialIndex<Value> {
  return new DynamicRTree<Value>();
}
