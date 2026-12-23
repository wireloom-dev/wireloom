// Pure: what a renderer needs from the kernel. An edge is 1..n cubic segments of 8 numbers
// (start, control 1, control 2, end). Straight and step edges are cubics too, so one buffer layout,
// one vertex shader, one bounding box and one distance function cover every built-in edge type.

export type EdgeKind = 'bezier' | 'straight' | 'step';

/** Upstream `calculateControlOffset` with the default curvature 0.25. */
const offset = (distance: number) => (distance >= 0 ? 0.5 * distance : 0.25 * 25 * Math.sqrt(-distance));

const line = (out: number[], ax: number, ay: number, bx: number, by: number) =>
  out.push(ax, ay, ax + (bx - ax) / 3, ay + (by - ay) / 3, bx - (bx - ax) / 3, by - (by - ay) / 3, bx, by);

/** Source handle on the right, target handle on the left. */
export function segments(kind: string, sx: number, sy: number, tx: number, ty: number): number[] {
  const out: number[] = [];
  if (kind === 'straight') line(out, sx, sy, tx, ty);
  else if (kind === 'step') {
    const mx = (sx + tx) / 2;
    line(out, sx, sy, mx, sy);
    line(out, mx, sy, mx, ty);
    line(out, mx, ty, tx, ty);
  } else out.push(sx, sy, sx + offset(tx - sx), sy, tx - offset(tx - sx), ty, tx, ty);
  return out;
}

export function toPath(s: ArrayLike<number>): string {
  let d = `M${String(s[0])},${String(s[1])}`;
  for (let i = 0; i < s.length; i += 8)
    d += ` C${String(s[i + 2])},${String(s[i + 3])} ${String(s[i + 4])},${String(s[i + 5])} ${String(s[i + 6])},${String(s[i + 7])}`;
  return d;
}

const at = (s: ArrayLike<number>, i: number) => s[i] ?? 0;

/** Control-hull bounds: conservative (never smaller than the curve) and cheap. */
export function hullBounds(s: ArrayLike<number>, o: number): [number, number, number, number] {
  return [
    Math.min(at(s, o), at(s, o + 2), at(s, o + 4), at(s, o + 6)),
    Math.min(at(s, o + 1), at(s, o + 3), at(s, o + 5), at(s, o + 7)),
    Math.max(at(s, o), at(s, o + 2), at(s, o + 4), at(s, o + 6)),
    Math.max(at(s, o + 1), at(s, o + 3), at(s, o + 5), at(s, o + 7)),
  ];
}

/** Distance from a point to one cubic, flattened into `steps` chords. */
export function distanceToSegment(s: ArrayLike<number>, o: number, px: number, py: number, steps = 24): number {
  let ax = at(s, o);
  let ay = at(s, o + 1);
  let best = Infinity;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    const bx = a * at(s, o) + b * at(s, o + 2) + c * at(s, o + 4) + d * at(s, o + 6);
    const by = a * at(s, o + 1) + b * at(s, o + 3) + c * at(s, o + 5) + d * at(s, o + 7);
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const k = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
    best = Math.min(best, (px - ax - k * dx) ** 2 + (py - ay - k * dy) ** 2);
    ax = bx;
    ay = by;
  }
  return Math.sqrt(best);
}
