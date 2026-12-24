/* eslint-disable @typescript-eslint/no-non-null-assertion --
   Every index comes from the tree or from `toForceTask()`, which has checked the edges. A default for each of the
   hundred reads would be code that never runs. */

/*
 * The force simulation in JavaScript. `wasm/force.rs` is the same, line by line and in the same order, so that both
 * give the same numbers to the last bit. Change both together; `force-kernel.spec.ts` compares them.
 */
/** The number of bodies in a leaf of the tree. */
const LEAF = 8;
/** How many nodes of the tree have one parent. */
const FAN = 4;
/** How large a group of bodies may look from another one, squared, to push as if it were one body. */
const THETA = 0.81;
/** How much of its warmth the simulation loses in a step. */
const COOLING = 0.0228;
/** What is left of a velocity after a step. */
const FRICTION = 0.6;
/** How strongly the bodies are drawn to the origin, so that parts that are not joined stay together. */
const GRAVITY = 0.05;
/** The bodies are put in order on a grid of so many columns and rows. */
const CELLS = 2048;
/** Enough for a tree of thirty levels: of each level at most three nodes wait. */
const STACK = 128;

/** Bodies, the springs between them and how the simulation runs, as numbers. */
export interface ForceTask {
  /** The centre of each body. The result is written here. */
  readonly x: Float64Array<ArrayBuffer>;
  /** The centre of each body. The result is written here. */
  readonly y: Float64Array<ArrayBuffer>;
  /** The circle around each body that no other circle enters. */
  readonly radius: Float64Array<ArrayBuffer>;
  /** 1 for a body that moves, 0 for one that stays. */
  readonly free: Float64Array<ArrayBuffer>;
  /** The body at the start of each spring. */
  readonly source: Uint32Array<ArrayBuffer>;
  /** The body at the end of each spring. */
  readonly target: Uint32Array<ArrayBuffer>;
  /** How long each spring wants to be. */
  readonly length: Float64Array<ArrayBuffer>;
  /** How strongly each spring pulls. */
  readonly strength: Float64Array<ArrayBuffer>;
  /** The part of the pull that moves the target; the rest moves the source. */
  readonly bias: Float64Array<ArrayBuffer>;
  /** How much two bodies push each other away. */
  readonly repulsion: number;
  /** How much the bodies move at first. */
  readonly warmth: number;
  /** How many steps to take. */
  readonly steps: number;
}

/** Puts a zero between the bits of a number below 2048. */
function spread(value: number): number {
  let bits = value;
  bits = (bits | (bits << 8)) & 0x00ff00ff;
  bits = (bits | (bits << 4)) & 0x0f0f0f0f;
  bits = (bits | (bits << 2)) & 0x33333333;
  return (bits | (bits << 1)) & 0x55555555;
}

class Simulation {
  private readonly n: number;
  private readonly vx: Float64Array;
  private readonly vy: Float64Array;

  // The bodies in the order of a curve that fills the plane, so that neighbours in it are neighbours in the plane.
  private readonly order: Uint32Array;
  private readonly other: Uint32Array;
  private readonly keys: Uint32Array;
  private readonly counts = new Uint32Array(CELLS);
  private readonly sx: Float64Array;
  private readonly sy: Float64Array;
  private readonly sr: Float64Array;

  // A tree over that order. First come the leaves, then the nodes above them, level by level, and last the root, which
  // is never a leaf. A node has the box and the centre of mass of its bodies, and the range of its children; the
  // children of a leaf are bodies.
  private readonly leaves: number;
  private readonly size: number;
  private readonly from: Uint32Array;
  private readonly to: Uint32Array;
  private readonly x0: Float64Array;
  private readonly y0: Float64Array;
  private readonly x1: Float64Array;
  private readonly y1: Float64Array;
  private readonly cx: Float64Array;
  private readonly cy: Float64Array;
  private readonly mass: Float64Array;

  // What pushes the bodies of one leaf.
  private readonly lx: Float64Array;
  private readonly ly: Float64Array;
  private readonly lm: Float64Array;

  /** The nodes whose children are still to be looked at. */
  private readonly stack = new Uint32Array(STACK);

  constructor(private readonly task: ForceTask) {
    const n = (this.n = task.x.length);
    this.leaves = Math.ceil(n / LEAF);
    // The number of nodes is less than this: each level has a quarter of the one below, rounded up.
    const most = 2 * this.leaves + 16;
    this.from = new Uint32Array(most);
    this.to = new Uint32Array(most);
    let size = 0;
    for (let body = 0; body < n; body += LEAF) size = this.add(size, body, Math.min(body + LEAF, n));
    let below = 0;
    do {
      const above = size;
      for (let child = below; child < above; child += FAN) size = this.add(size, child, Math.min(child + FAN, above));
      below = above;
    } while (size - below > 1);
    this.size = size;
    this.vx = new Float64Array(n);
    this.vy = new Float64Array(n);
    this.sx = new Float64Array(n);
    this.sy = new Float64Array(n);
    this.sr = new Float64Array(n);
    this.x0 = new Float64Array(size);
    this.y0 = new Float64Array(size);
    this.x1 = new Float64Array(size);
    this.y1 = new Float64Array(size);
    this.cx = new Float64Array(size);
    this.cy = new Float64Array(size);
    this.mass = new Float64Array(size);
    this.lx = new Float64Array(n + size + 1);
    this.ly = new Float64Array(n + size + 1);
    this.lm = new Float64Array(n + size + 1);
    this.order = new Uint32Array(n);
    this.other = new Uint32Array(n);
    this.keys = new Uint32Array(n);
  }

  private add(node: number, from: number, to: number): number {
    this.from[node] = from;
    this.to[node] = to;
    return node + 1;
  }

  run(): void {
    const { repulsion, warmth, steps } = this.task;
    let alpha = warmth;
    for (let step = 0; step < steps; step++) {
      alpha -= alpha * COOLING;
      this.pull(alpha);
      this.sort();
      this.repel(repulsion * alpha);
      this.collide();
      this.move(GRAVITY * alpha);
    }
  }

  /** Each spring pulls its ends together, or pushes them apart when it is too short. */
  private pull(alpha: number): void {
    const { vx, vy } = this;
    const { x, y, source, target, length, strength, bias } = this.task;
    for (let spring = 0; spring < source.length; spring++) {
      const a = source[spring]!;
      const b = target[spring]!;
      let dx = x[b]! + vx[b]! - (x[a]! + vx[a]!);
      const dy = y[b]! + vy[b]! - (y[a]! + vy[a]!);
      let square = dx * dx + dy * dy;
      if (square === 0) {
        // Two at the same place have no direction to go, so they go sideways.
        dx = 1;
        square = 1;
      }
      const distance = Math.sqrt(square);
      const pull = ((distance - length[spring]!) / distance) * alpha * strength[spring]!;
      const byX = dx * pull;
      const byY = dy * pull;
      const part = bias[spring]!;
      const rest = 1 - part;
      vx[b]! -= byX * part;
      vy[b]! -= byY * part;
      vx[a]! += byX * rest;
      vy[a]! += byY * rest;
    }
  }

  /** Puts the bodies in order. */
  private sort(): void {
    const { n, keys, order, other } = this;
    const { x, y } = this.task;
    let left = x[0]!;
    let right = left;
    let upper = y[0]!;
    let lower = upper;
    for (let i = 1; i < n; i++) {
      left = Math.min(left, x[i]!);
      right = Math.max(right, x[i]!);
      upper = Math.min(upper, y[i]!);
      lower = Math.max(lower, y[i]!);
    }
    const scale = (CELLS - 1) / Math.max(right - left, lower - upper, 1);
    for (let i = 0; i < n; i++) {
      const column = ((x[i]! - left) * scale) | 0;
      const row = ((y[i]! - upper) * scale) | 0;
      keys[i] = spread(column) | (spread(row) << 1);
      other[i] = i;
    }
    this.sortDigit(other, order, 0);
    this.sortDigit(order, other, 11);
    order.set(other);
  }

  /** One pass of a radix sort. */
  private sortDigit(from: Uint32Array, to: Uint32Array, shift: number): void {
    const { keys, counts } = this;
    counts.fill(0);
    for (const body of from) counts[(keys[body]! >>> shift) & (CELLS - 1)]!++;
    let sum = 0;
    for (let digit = 0; digit < CELLS; digit++) {
      const count = counts[digit]!;
      counts[digit] = sum;
      sum += count;
    }
    for (const body of from) to[counts[(keys[body]! >>> shift) & (CELLS - 1)]!++] = body;
  }

  /** The boxes of the nodes above the leaves. */
  private box(): void {
    const { from, to, x0, y0, x1, y1 } = this;
    for (let node = this.leaves; node < this.size; node++) {
      const begin = from[node]!;
      let left = x0[begin]!;
      let upper = y0[begin]!;
      let right = x1[begin]!;
      let lower = y1[begin]!;
      for (let child = begin + 1; child < to[node]!; child++) {
        left = Math.min(left, x0[child]!);
        upper = Math.min(upper, y0[child]!);
        right = Math.max(right, x1[child]!);
        lower = Math.max(lower, y1[child]!);
      }
      x0[node] = left;
      y0[node] = upper;
      x1[node] = right;
      y1[node] = lower;
    }
  }

  /** All bodies push each other away. */
  private repel(force: number): void {
    const { n, from, to, order, sx, sy, vx, vy, lx, ly, lm } = this;
    const { x, y } = this.task;
    for (let i = 0; i < n; i++) {
      sx[i] = x[order[i]!]!;
      sy[i] = y[order[i]!]!;
    }
    this.weigh();
    for (let leaf = 0; leaf < this.leaves; leaf++) {
      const count = this.pushers(leaf);
      for (let i = from[leaf]!; i < to[leaf]!; i++) {
        const atX = sx[i]!;
        const atY = sy[i]!;
        // The kernel computes two at once, and the order of the additions changes the result. So there are two sums
        // here as well.
        let evenX = 0;
        let evenY = 0;
        let oddX = 0;
        let oddY = 0;
        for (let j = 0; j < count; j += 2) {
          let dx = lx[j]! - atX;
          let dy = ly[j]! - atY;
          let square = dx * dx + dy * dy;
          let push = lm[j]! / (square > 1 ? square : 1);
          evenX += dx * push;
          evenY += dy * push;
          dx = lx[j + 1]! - atX;
          dy = ly[j + 1]! - atY;
          square = dx * dx + dy * dy;
          push = lm[j + 1]! / (square > 1 ? square : 1);
          oddX += dx * push;
          oddY += dy * push;
        }
        const body = order[i]!;
        vx[body]! -= force * (evenX + oddX);
        vy[body]! -= force * (evenY + oddY);
      }
    }
  }

  /** The box and the centre of mass of each node. */
  private weigh(): void {
    const { from, to, leaves, sx, sy, x0, y0, x1, y1, cx, cy, mass } = this;
    for (let leaf = 0; leaf < leaves; leaf++) {
      const begin = from[leaf]!;
      const end = to[leaf]!;
      let left = sx[begin]!;
      let right = left;
      let upper = sy[begin]!;
      let lower = upper;
      let sumX = left;
      let sumY = upper;
      for (let i = begin + 1; i < end; i++) {
        left = Math.min(left, sx[i]!);
        right = Math.max(right, sx[i]!);
        upper = Math.min(upper, sy[i]!);
        lower = Math.max(lower, sy[i]!);
        sumX += sx[i]!;
        sumY += sy[i]!;
      }
      x0[leaf] = left;
      y0[leaf] = upper;
      x1[leaf] = right;
      y1[leaf] = lower;
      cx[leaf] = sumX / (end - begin);
      cy[leaf] = sumY / (end - begin);
      mass[leaf] = end - begin;
    }
    this.box();
    for (let node = leaves; node < this.size; node++) {
      let sumX = 0;
      let sumY = 0;
      let sum = 0;
      for (let child = from[node]!; child < to[node]!; child++) {
        const weight = mass[child]!;
        sumX += cx[child]! * weight;
        sumY += cy[child]! * weight;
        sum += weight;
      }
      cx[node] = sumX / sum;
      cy[node] = sumY / sum;
      mass[node] = sum;
    }
  }

  /**
   * Collects what pushes the bodies of a leaf: bodies that are near, and groups that are far enough away to count as
   * one body. Returns how many there are, filled up to an even number.
   */
  private pushers(leaf: number): number {
    const { from, to, leaves, stack, x0, y0, x1, y1, cx, cy, mass, sx, sy, lx, ly, lm } = this;
    const left = x0[leaf]!;
    const upper = y0[leaf]!;
    const right = x1[leaf]!;
    const lower = y1[leaf]!;
    let count = 0;
    let depth = 1;
    stack[0] = this.size - 1;
    while (depth > 0) {
      const node = stack[--depth]!;
      for (let child = from[node]!; child < to[node]!; child++) {
        const atX = cx[child]!;
        const atY = cy[child]!;
        const dx = Math.max(left - atX, atX - right, 0);
        const dy = Math.max(upper - atY, atY - lower, 0);
        const wide = Math.max(x1[child]! - x0[child]!, y1[child]! - y0[child]!);
        if (wide * wide < THETA * (dx * dx + dy * dy)) {
          lx[count] = atX;
          ly[count] = atY;
          lm[count++] = mass[child]!;
        } else if (child >= leaves) {
          stack[depth++] = child;
        } else {
          for (let i = from[child]!; i < to[child]!; i++) {
            lx[count] = sx[i]!;
            ly[count] = sy[i]!;
            lm[count++] = 1;
          }
        }
      }
    }
    if (count % 2 > 0) lx[count] = ly[count] = lm[count++] = 0;
    return count;
  }

  /** Circles that would overlap after this step push each other away. */
  private collide(): void {
    const { n, from, to, leaves, order, stack, sx, sy, sr, vx, vy, x0, y0, x1, y1 } = this;
    const { x, y, radius } = this.task;
    for (let i = 0; i < n; i++) {
      const body = order[i]!;
      sx[i] = x[body]! + vx[body]!;
      sy[i] = y[body]! + vy[body]!;
      sr[i] = radius[body]!;
    }
    // From here on the boxes are the ones of the circles.
    for (let leaf = 0; leaf < leaves; leaf++) {
      let left = Infinity;
      let right = -Infinity;
      let upper = Infinity;
      let lower = -Infinity;
      for (let i = from[leaf]!; i < to[leaf]!; i++) {
        left = Math.min(left, sx[i]! - sr[i]!);
        right = Math.max(right, sx[i]! + sr[i]!);
        upper = Math.min(upper, sy[i]! - sr[i]!);
        lower = Math.max(lower, sy[i]! + sr[i]!);
      }
      x0[leaf] = left;
      y0[leaf] = upper;
      x1[leaf] = right;
      y1[leaf] = lower;
    }
    this.box();
    for (let leaf = 0; leaf < leaves; leaf++) {
      const left = x0[leaf]!;
      const upper = y0[leaf]!;
      const right = x1[leaf]!;
      const lower = y1[leaf]!;
      let depth = 1;
      stack[0] = this.size - 1;
      while (depth > 0) {
        const node = stack[--depth]!;
        for (let child = from[node]!; child < to[node]!; child++) {
          if (x0[child]! > right || x1[child]! < left || y0[child]! > lower || y1[child]! < upper) continue;
          if (child >= leaves) stack[depth++] = child;
          else if (child >= leaf) this.separate(leaf, child);
        }
      }
    }
  }

  /** The circles of one leaf against the ones of another, or of the same one. */
  private separate(one: number, two: number): void {
    const { from, to, order, sx, sy, sr, vx, vy } = this;
    const left = this.x0[two]!;
    const upper = this.y0[two]!;
    const right = this.x1[two]!;
    const lower = this.y1[two]!;
    const last = to[two]!;
    for (let i = from[one]!; i < to[one]!; i++) {
      const atX = sx[i]!;
      const atY = sy[i]!;
      const r = sr[i]!;
      if (atX - r > right || atX + r < left || atY - r > lower || atY + r < upper) continue;
      let moveX = 0;
      let moveY = 0;
      for (let j = one === two ? i + 1 : from[two]!; j < last; j++) {
        let dx = atX - sx[j]!;
        const dy = atY - sy[j]!;
        const q = sr[j]!;
        const reach = r + q;
        let square = dx * dx + dy * dy;
        if (square >= reach * reach) continue;
        if (square === 0) {
          dx = 1;
          square = 1;
        }
        const distance = Math.sqrt(square);
        const push = (reach - distance) / distance;
        // The larger one moves less.
        const share = (q * q) / (r * r + q * q);
        const rest = 1 - share;
        const byX = dx * push;
        const byY = dy * push;
        moveX += byX * share;
        moveY += byY * share;
        const backX = byX * rest;
        const backY = byY * rest;
        sx[j]! -= backX;
        sy[j]! -= backY;
        vx[order[j]!]! -= backX;
        vy[order[j]!]! -= backY;
      }
      sx[i] = atX + moveX;
      sy[i] = atY + moveY;
      vx[order[i]!]! += moveX;
      vy[order[i]!]! += moveY;
    }
  }

  /** The bodies are drawn to the origin a little, lose speed and move. */
  private move(gravity: number): void {
    const { n, vx, vy } = this;
    const { x, y, free } = this.task;
    for (let i = 0; i < n; i++) {
      vx[i] = (vx[i]! - x[i]! * gravity) * FRICTION * free[i]!;
      vy[i] = (vy[i]! - y[i]! * gravity) * FRICTION * free[i]!;
      x[i]! += vx[i]!;
      y[i]! += vy[i]!;
    }
  }
}

/** Runs a task. The result is in its `x` and `y`. */
export function simulate(task: ForceTask): void {
  if (task.x.length > 0) new Simulation(task).run();
}
