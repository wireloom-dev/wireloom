// The JavaScript side of kernels.rs: same algorithms, same order of operations.
export function scan(boxes, n, x0, y0, x1, y1, out) {
  let found = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (boxes[o] <= x1 && boxes[o + 2] >= x0 && boxes[o + 1] <= y1 && boxes[o + 3] >= y0) out[found++] = i;
  }
  return found;
}

const range = [0, 0];
function visit(t, p0, p1, p2, p3) {
  if (t > 0 && t < 1) {
    const u = 1 - t;
    const v = u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    range[0] = Math.min(range[0], v);
    range[1] = Math.max(range[1], v);
  }
}
function axis(p0, p1, p2, p3) {
  range[0] = Math.min(p0, p3);
  range[1] = Math.max(p0, p3);
  const a = p3 - 3 * p2 + 3 * p1 - p0;
  const b = 2 * (p2 - 2 * p1 + p0);
  const c = p1 - p0;
  if (Math.abs(a) < 1e-9) {
    if (b !== 0) visit(-c / b, p0, p1, p2, p3);
  } else {
    const d = b * b - 4 * a * c;
    if (d >= 0) {
      visit((-b + Math.sqrt(d)) / (2 * a), p0, p1, p2, p3);
      visit((-b - Math.sqrt(d)) / (2 * a), p0, p1, p2, p3);
    }
  }
}

export function bounds(c, n, out) {
  for (let i = 0; i < n; i++) {
    const s = i * 8;
    const o = i * 4;
    axis(c[s], c[s + 2], c[s + 4], c[s + 6]);
    out[o] = range[0];
    out[o + 2] = range[1];
    axis(c[s + 1], c[s + 3], c[s + 5], c[s + 7]);
    out[o + 1] = range[0];
    out[o + 3] = range[1];
  }
}

export function force(pos, n, edges, m, disp) {
  const k = 100;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 2];
    const y = pos[i * 2 + 1];
    let sx = 0;
    let sy = 0;
    for (let j = 0; j < n; j++) {
      const dx = x - pos[j * 2];
      const dy = y - pos[j * 2 + 1];
      const f = (k * k) / (dx * dx + dy * dy + 0.01);
      sx += dx * f;
      sy += dy * f;
    }
    disp[i * 2] = sx;
    disp[i * 2 + 1] = sy;
  }
  for (let e = 0; e < m; e++) {
    const a = edges[e * 2] * 2;
    const b = edges[e * 2 + 1] * 2;
    const dx = pos[a] - pos[b];
    const dy = pos[a + 1] - pos[b + 1];
    const f = Math.sqrt(dx * dx + dy * dy) / k;
    disp[a] -= dx * f;
    disp[a + 1] -= dy * f;
    disp[b] += dx * f;
    disp[b + 1] += dy * f;
  }
  for (let i = 0; i < n * 2; i++) pos[i] += Math.max(-10, Math.min(10, disp[i]));
}

export function repel(xs, ys, n, disp) {
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    let sx = 0;
    let sy = 0;
    for (let j = 0; j < n; j++) {
      const dx = x - xs[j];
      const dy = y - ys[j];
      const f = 10000 / (dx * dx + dy * dy + 0.01);
      sx += dx * f;
      sy += dy * f;
    }
    disp[i * 2] = sx;
    disp[i * 2 + 1] = sy;
  }
}

// A binary heap over two parallel typed arrays, sized once.
let priorities = new Uint32Array(1024);
let states = new Uint32Array(1024);
let size = 0;
function push(priority, state) {
  if (size === priorities.length) {
    const p = new Uint32Array(size * 2);
    const s = new Uint32Array(size * 2);
    p.set(priorities);
    s.set(states);
    priorities = p;
    states = s;
  }
  let i = size++;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (priorities[parent] <= priority) break;
    priorities[i] = priorities[parent];
    states[i] = states[parent];
    i = parent;
  }
  priorities[i] = priority;
  states[i] = state;
}
let topPriority = 0;
let topState = 0;
function pop() {
  if (!size) return false;
  topPriority = priorities[0];
  topState = states[0];
  const priority = priorities[--size];
  const state = states[size];
  if (size > 0) {
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= size) break;
      if (child + 1 < size && priorities[child + 1] < priorities[child]) child++;
      if (priorities[child] >= priority) break;
      priorities[i] = priorities[child];
      states[i] = states[child];
      i = child;
    }
    priorities[i] = priority;
    states[i] = state;
  }
  return true;
}

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
export function route(grid, w, h, pairs, count, out) {
  const best = new Uint32Array(w * h * 4);
  for (let r = 0; r < count; r++) {
    const from = pairs[r * 2];
    const to = pairs[r * 2 + 1];
    const tx = to % w;
    const ty = (to / w) | 0;
    const estimate = (x, y) => (Math.abs(x - tx) + Math.abs(y - ty)) * 10;
    best.fill(0xffffffff);
    size = 0;
    for (let direction = 0; direction < 4; direction++) {
      best[from * 4 + direction] = 0;
      push(estimate(from % w, (from / w) | 0), from * 4 + direction);
    }
    out[r] = 0xffffffff;
    while (pop()) {
      const cell = topState >>> 2;
      const direction = topState & 3;
      const x = cell % w;
      const y = (cell / w) | 0;
      const cost = best[topState];
      if (topPriority > cost + estimate(x, y)) continue;
      if (cell === to) {
        out[r] = cost;
        break;
      }
      for (let next = 0; next < 4; next++) {
        const nx = x + DX[next];
        const ny = y + DY[next];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (grid[n] !== 0) continue;
        const step = cost + 10 + (next === direction ? 0 : 5);
        if (step < best[n * 4 + next]) {
          best[n * 4 + next] = step;
          push(step + estimate(nx, ny), n * 4 + next);
        }
      }
    }
  }
}
