import { shapeHandles, shapeOutline, type ShapeType } from './outlines';
import { defaultShapeSize, shapeTypes, toShapeType } from './outlines';

interface Point {
  readonly x: number;
  readonly y: number;
}

/** The points of an arc, by the conversion of the SVG specification, without rotation. */
function arcPoints(from: Point, rx: number, ry: number, large: number, sweep: number, to: Point): Point[] {
  if (rx === 0 || ry === 0) return [from, to];
  const x = (from.x - to.x) / 2;
  const y = (from.y - to.y) / 2;
  const scale = Math.max(1, Math.sqrt((x * x) / (rx * rx) + (y * y) / (ry * ry)));
  const a = rx * scale;
  const b = ry * scale;
  const below = a * a * y * y + b * b * x * x;
  const factor = below === 0 ? 0 : (large === sweep ? -1 : 1) * Math.sqrt(Math.max(a * a * b * b - below, 0) / below);
  const cx = (factor * a * y) / b;
  const cy = (-factor * b * x) / a;
  const start = Math.atan2((y - cy) / b, (x - cx) / a);
  let turn = Math.atan2((-y - cy) / b, (-x - cx) / a) - start;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  const steps = 1_000;
  return Array.from({ length: steps + 1 }, (_, step) => {
    const angle = start + (turn * step) / steps;
    return {
      x: cx + (from.x + to.x) / 2 + a * Math.cos(angle),
      y: cy + (from.y + to.y) / 2 + b * Math.sin(angle),
    };
  });
}

/** The straight pieces of a path of `M`, `L`, `A` and `Z`. */
function segments(path: string): [Point, Point][] {
  const out: [Point, Point][] = [];
  let at: Point = { x: 0, y: 0 };
  let start = at;
  const line = (to: Point): void => {
    out.push([at, to]);
    at = to;
  };
  for (const [command, rest = ''] of path.matchAll(/[MLAZ]([^MLAZ]*)/g)) {
    const values = rest.trim().split(/\s+/).map(Number);
    const name = command.charAt(0);
    const end = { x: values.at(-2) ?? 0, y: values.at(-1) ?? 0 };
    if (name === 'M') at = start = end;
    else if (name === 'L') line(end);
    else if (name === 'Z') line(start);
    else {
      const [rx = 0, ry = 0, , large = 0, sweep = 0] = values;
      for (const point of arcPoints(at, rx, ry, large, sweep, end).slice(1)) line(point);
    }
  }
  return out;
}

function distance(point: Point, pieces: readonly [Point, Point][]): number {
  let best = Infinity;
  for (const [a, b] of pieces) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
    best = Math.min(best, Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy));
  }
  return best;
}

const sizes: readonly (readonly [number, number])[] = [
  [150, 80],
  [100, 100],
  [37, 213],
  [5000, 24],
  [24, 5000],
  [300, 1],
  [1, 300],
  [1, 1],
  [0, 0],
];

describe('the outlines', () => {
  it.each(shapeTypes)('%s has its handles on its outline at every size', (type) => {
    for (const [width, height] of sizes) {
      const { path, handles } = shapeOutline(type, width, height);
      const pieces = segments(path);
      // A tenth of a pixel, and a little for the rounding of very long shapes.
      const tolerance = 0.01 + Math.max(width, height) * 1e-5;
      for (const handle of handles) {
        expect(distance(handle, pieces), `${type} ${String(width)}x${String(height)} ${handle.side}`).toBeLessThan(
          tolerance,
        );
      }
    }
  });

  it.each(shapeTypes)('%s stays inside its box, and so does its text', (type) => {
    for (const [width, height] of sizes) {
      const { path, detail, textBox, handles } = shapeOutline(type, width, height);
      // One assertion for all points: an assertion for each of them takes seconds.
      const outside = [...segments(path), ...segments(detail)]
        .flat()
        .filter(({ x, y }) => x < -0.01 || x > width + 0.01 || y < -0.01 || y > height + 0.01);
      expect(outside).toEqual([]);
      expect(Math.min(textBox.width, textBox.height, textBox.x, textBox.y)).toBeGreaterThanOrEqual(0);
      expect(textBox.x + textBox.width).toBeLessThanOrEqual(width + 0.01);
      expect(textBox.y + textBox.height).toBeLessThanOrEqual(height + 0.01);
      expect([path, detail, JSON.stringify(handles)].join()).not.toMatch(/NaN|Infinity|-\d/);
    }
  });

  it('puts handles beside the middle of the side where the outline is not there', () => {
    const places = (type: ShapeType) =>
      Object.fromEntries(shapeOutline(type, 200, 80).handles.map(({ side, x, y }) => [side, [x, y]]));
    expect(places('parallelogram')).toEqual({ top: [120, 0], right: [180, 40], bottom: [80, 80], left: [20, 40] });
    expect(places('triangle')).toEqual({ top: [100, 0], right: [150, 40], bottom: [100, 80], left: [50, 40] });
    expect(places('annotation')).toEqual({ left: [0, 40] });
    expect(places('text')).toEqual({});
  });

  it('is what the example of the documentation says', () => {
    expect(shapeOutline('diamond', 100, 60).path).toBe('M 50 0 L 100 30 L 50 60 L 0 30 Z');
  });

  it('gives `Node.handles` whose boxes are centred on the handles', () => {
    expect(shapeHandles('diamond', 100, 60)).toEqual(
      shapeOutline('diamond', 100, 60).handles.map(({ side, type, x, y }) => ({
        id: side,
        type,
        position: side,
        x: x - 3,
        y: y - 3,
        width: 6,
        height: 6,
      })),
    );
    expect(shapeHandles('text', 100, 60)).toEqual([]);
  });

  it('takes a type it does not know for a rectangle, and gives each type a size', () => {
    expect(toShapeType('task')).toBe('rectangle');
    expect(toShapeType('cylinder')).toBe('cylinder');
    expect(toShapeType('constructor')).toBe('rectangle');
    expect(defaultShapeSize('note')).toEqual({ width: 150, height: 100 });
    expect(defaultShapeSize('ellipse')).toEqual({ width: 150, height: 80 });
  });
});
