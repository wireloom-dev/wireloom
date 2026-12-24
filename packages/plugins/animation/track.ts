import { samplePath } from '@wireloom/kernel';

/** A path as a polyline with the length up to each vertex: measured once, read in every frame. */
export interface Track {
  readonly points: readonly { readonly x: number; readonly y: number }[];
  readonly lengths: readonly number[];
  readonly bounds: { readonly x: number; readonly y: number; readonly x2: number; readonly y2: number };
}

/** How far the polyline may be from the path, in flow units. */
const MAX_ERROR = 0.5;

export function trackOf(path: string): Track {
  const points = samplePath(path, MAX_ERROR);
  let total = 0;
  const lengths = points.map((point, index) => {
    const before = points[index - 1] ?? point;
    return (total += Math.hypot(point.x - before.x, point.y - before.y));
  });
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const bounds = {
    x: xs.reduce((a, b) => Math.min(a, b)),
    y: ys.reduce((a, b) => Math.min(a, b)),
    x2: xs.reduce((a, b) => Math.max(a, b)),
    y2: ys.reduce((a, b) => Math.max(a, b)),
  };
  return { points, lengths, bounds };
}

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * The `transform` of an element at a fraction of the length of a track, turned into its direction.
 *
 * @param fraction - 0 at the start, up to 1 at the end
 */
export function transformAt({ points, lengths }: Track, fraction: number): string {
  const length = fraction * (lengths[lengths.length - 1] ?? 0);
  // The first vertex that is not short of the length, and at least the second.
  let low = 1;
  let high = points.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((lengths[middle] ?? 0) < length) low = middle + 1;
    else high = middle;
  }
  const from = points[low - 1];
  const to = points[low] ?? from;
  if (!from || !to) return '';
  const start = lengths[low - 1] ?? 0;
  const piece = (lengths[low] ?? start) - start;
  const share = piece > 0 ? (length - start) / piece : 0;
  const x = from.x + (to.x - from.x) * share;
  const y = from.y + (to.y - from.y) * share;
  const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  return `translate(${String(round(x))} ${String(round(y))}) rotate(${String(round(angle))})`;
}
