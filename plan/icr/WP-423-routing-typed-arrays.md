# WP-423: orthogonal routing, 1.5 to 2 times as fast without WebAssembly

Status: done
Requested by: agent-423 on 2026-12-24
Blocks: nothing. It is an offer for whoever owns `packages/routing`

## Need

I measured the search of the router (`packages/routing/src/grid-search.ts`) in WebAssembly for WP-423. It is 2.1 to 2.8 times as fast as the code of today, but only 1.2 to 1.7 times as fast as the same search in JavaScript over typed arrays. So most of the gain does not need WebAssembly, and a kernel for routing does not ship. The numbers are in `plan/reports/WP-423.md`.

## Smallest change that would work

`searchLine()` with typed arrays that are kept from one search to the next, directions as numbers instead of points, and a heap of three typed arrays. All 2,800 routes of the measurement are the same as today. This is the prototype, to be written in the style of the package:

```js
const linesIn = (v, from, to) => { v.push(from, to); const s = Float64Array.from(v.filter((x) => x >= from && x <= to)).sort(); let k = 0; for (let i = 0; i < s.length; i++) if (i === 0 || s[i] !== s[k - 1]) s[k++] = s[i]; return s.subarray(0, k); };
const after = (l, v, eq) => { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (l[m] > v || (eq && l[m] === v)) hi = m; else lo = m + 1; } return lo; };
let cap = 0, right, down, costs, origins; let hc = new Float64Array(4096), ho = new Uint32Array(4096), hs = new Uint32Array(4096), hn = 0;
const push = (c, o, s) => { if (hn === hc.length) { const g = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; }; hc = g(hc); ho = g(ho); hs = g(hs); } let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (!(c < hc[p] || (c === hc[p] && o > ho[p]))) break; hc[i] = hc[p]; ho[i] = ho[p]; hs[i] = hs[p]; i = p; } hc[i] = c; ho[i] = o; hs[i] = s; };
const pop = () => { if (!hn) return -1; const f = hs[0]; hn--; const c = hc[hn], o = ho[hn], s = hs[hn]; if (hn) { let i = 0; for (;;) { let l = 2 * i + 1; if (l >= hn) break; if (l + 1 < hn && (hc[l + 1] < hc[l] || (hc[l + 1] === hc[l] && ho[l + 1] > ho[l]))) l++; if (!(hc[l] < c || (hc[l] === c && ho[l] > o))) break; hc[i] = hc[l]; ho[i] = ho[l]; hs[i] = hs[l]; i = l; } hc[i] = c; ho[i] = o; hs[i] = s; } return f; };
const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
export function searchLine({ from, to, out, into }, walls, area) {
  const vx = [from.x, to.x, (from.x + to.x) / 2], vy = [from.y, to.y, (from.y + to.y) / 2];
  for (const w of walls) { vx.push(w.left, w.right); vy.push(w.top, w.bottom); }
  const xs = linesIn(vx, area.left, area.right), ys = linesIn(vy, area.top, area.bottom), cols = xs.length, n = cols * ys.length;
  if (n > 250000) return { open: true };
  if (n > cap) { cap = n; right = new Uint8Array(n); down = new Uint8Array(n); costs = new Float64Array(2 * n); origins = new Int32Array(2 * n); }
  right.fill(0, 0, n); down.fill(0, 0, n); costs.fill(Infinity, 0, 2 * n); origins.fill(-1, 0, 2 * n);
  for (const w of walls) { const fc = after(xs, w.left, false), lc = after(xs, w.right, true), fr = after(ys, w.top, false), lr = after(ys, w.bottom, true);
    for (let r = Math.max(0, fr - 1); r < lr; r++) for (let c = Math.max(0, fc - 1); c < lc; c++) { if (r >= fr) right[r * cols + c] = 1; if (c >= fc) down[r * cols + c] = 1; } }
  const next = (i, d) => { const c = i % cols; if (d === 0) return c < cols - 1 && !right[i] ? i + 1 : -1; if (d === 1) return c > 0 && !right[i - 1] ? i - 1 : -1; if (d === 2) return i < n - cols && !down[i] ? i + cols : -1; return i >= cols && !down[i - cols] ? i - cols : -1; };
  const border = (i) => { const c = i % cols; return c === 0 || c === cols - 1 || i < cols || i >= n - cols; };
  const start = after(ys, from.y, true) * cols + after(xs, from.x, true), goal = after(ys, to.y, true) * cols + after(xs, to.x, true);
  const ax = out.x === 0 ? 1 : 0, ia = into.x === 0 ? 1 : 0, first = 2 * start + ax; let order = 1, reaches = false; hn = 0; costs[first] = 0; push(0, 0, first);
  for (let st = pop(); st >= 0; st = pop()) {
    const cr = st >> 1; if (cr === goal) { const line = []; for (let s = st; s >= 0; s = origins[s]) { const c = s >> 1; line.push({ x: xs[c % cols], y: ys[(c / cols) | 0] }); } return { line: line.reverse(), open: true }; }
    reaches ||= border(cr); const hx = xs[cr % cols], hy = ys[(cr / cols) | 0], cost = costs[st];
    for (let d = 0; d < 4; d++) { if (st === first && DX[d] === -out.x && DY[d] === -out.y) continue; const nx = next(cr, d); if (nx < 0 || (nx === goal && DX[d] === -into.x && DY[d] === -into.y)) continue;
      const a = d < 2 ? 0 : 1, tx = xs[nx % cols], ty = ys[(nx / cols) | 0], r = cost + (Math.abs(tx - hx) + Math.abs(ty - hy)) + (a === (st & 1) ? 0 : 50), id = 2 * nx + a; if (r >= costs[id]) continue; costs[id] = r; origins[id] = st;
      const al = a === 0 ? ty === to.y : tx === to.x, b = al ? (a === ia ? 0 : 1) : a === ia ? 2 : 1; push(r + (Math.abs(to.x - tx) + Math.abs(to.y - ty) + b * 50), order++, id); }
  }
  if (!reaches) return { open: false };
  const seen = new Uint8Array(n), q = [goal]; seen[goal] = 1; for (let i = 0; i < q.length; i++) { if (border(q[i])) return { open: true }; for (let d = 0; d < 4; d++) { const x = next(q[i], d); if (x >= 0 && !seen[x]) { seen[x] = 1; q.push(x); } } } return { open: false };
}
```

The heap alone is not enough: with only that changed the time is the same (0.93 to 1.12 times as fast).

`routing` is at 9,985 B of its 10,000 B, so the change has to replace code and not add to it.

## Alternatives considered

- The kernel in WebAssembly. It would add a module and a dependency between two packages for a factor of 1.2 to 1.7.
- Nothing. 1,000 long routes take 0.4 s, and `workerRouter` already takes them off the page.

## Meanwhile

Nothing changes in `packages/routing`.

## Outcome

Accepted, and left to WP-312. It has to stay within the budget of the routing.

Done in WP-312, 1.5 to 2.1 times as fast for whole routes, with the same ways. The numbers and the differences from the prototype are in `plan/reports/WP-312-routing.md`.
