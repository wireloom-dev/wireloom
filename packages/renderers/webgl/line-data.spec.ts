import type { Edge } from '@wireloom/kernel';
import { edgeFlags, type EdgeScene } from '@wireloom/primitives';
import type { ɵAppearance as Appearance, ɵMarkerLook as MarkerLook } from '@wireloom/renderers/canvas';
import { LineData } from './line-data';
import type { Records } from './records';
import { CAP } from './shaders';

type Curve = readonly number[];
type Corner = readonly [x: number, y: number];

/** The lines through some points, as the kernel writes them. */
const through = (...corners: Corner[]): Curve[] =>
  corners.slice(1).map(([x2, y2], index) => {
    const [x, y] = corners[index] ?? [0, 0];
    const at = (part: number): Corner => [x + (x2 - x) * part, y + (y2 - y) * part];
    return [x, y, ...at(1 / 3), ...at(2 / 3), x2, y2];
  });

const marker: MarkerLook = {
  points: [
    { x: -5, y: -4 },
    { x: 0, y: 0 },
    { x: -5, y: 4 },
  ],
  filled: false,
  color: undefined,
  scale: 1,
  scalesWithLine: true,
  angle: undefined,
  reversed: true,
  strokeWidth: 1,
};
const plain: Appearance = {
  key: 'plain',
  stroke: undefined,
  width: undefined,
  opacity: 1,
  dash: [],
  animated: false,
  selected: false,
  start: undefined,
  end: undefined,
  label: undefined,
};
const styles = { line: 3, start: 4, end: 5 };

function sceneOf(...edges: { type?: string; curves: readonly Curve[] }[]): EdgeScene {
  const first = [0];
  for (const { curves } of edges) first.push((first.at(-1) ?? 0) + curves.length);
  return {
    edges: edges.map(({ type = 'step' }, index): Edge => ({ id: String(index), type, source: 'a', target: 'b' })),
    curves: new Float32Array(edges.flatMap(({ curves }) => curves.flat())),
    first: new Uint32Array(first),
    flags: new Uint8Array(edges.length).fill(edgeFlags.hidden),
    interaction: new Float32Array(edges.length),
  };
}

/** The records as numbers, with the style as the last one. */
const read = ({ numbers, stride, count }: Records) => {
  const whole = new Uint32Array(numbers.buffer);
  return Array.from({ length: count }, (_, record) => {
    const from = record * stride;
    const values = [...numbers.slice(from, from + stride - 1)];
    return [...values.map((value) => Math.round(value * 100) / 100 + 0), whole[from + stride - 1]];
  });
};

function write(scene: EdgeScene, look: Appearance | null = plain) {
  const data = new LineData();
  data.layOut(
    scene,
    scene.edges.map(() => look),
  );
  const fits = scene.edges.map((_, edge) => data.write(scene, edge, look, styles));
  expect(fits).not.toContain(false);
  return data;
}

describe('lines and curves', () => {
  it('are records of two kinds', () => {
    const bent = [10, 0, 20, 0, 20, 0, 20, 10];
    const { lines, curves, bend } = write(sceneOf({ curves: [...through([0, 0], [10, 0]), bent] }));
    expect(read(lines)).toEqual([[0, 0, 10, 0, 0, CAP, 0, 3]]);
    expect(read(curves)).toEqual([[...bent, 0, 0, CAP, 3]]);
    expect(bend).toBeCloseTo(Math.hypot(10, 0));
  });

  it('are always curves for a type that bends, as its line may be straight for a moment only', () => {
    const [straight = []] = through([0, 0], [30, 0]);
    const scene = sceneOf({ type: 'bezier', curves: [straight] }, { type: 'straight', curves: [straight] });
    const data = write(scene);
    expect([data.lines.count, data.curves.count]).toEqual([1, 1]);
    scene.curves.set([0, 0, 30, 30, 0, 30, 30, 0]);
    expect(data.write(scene, 0, plain, styles)).toBe(true);
    // A line has no room for a curve.
    scene.curves.set([0, 0, 30, 30, 0, 30, 30, 0], 8);
    expect(data.write(scene, 1, plain, styles)).toBe(false);
  });

  it('turn at their corners, unless one is too pointed for a tip', () => {
    const { lines } = write(sceneOf({ curves: through([0, 0], [10, 0], [10, 10], [20, 10], [0, 10.1]) }));
    expect(read(lines).map((record) => record.slice(5, 7))).toEqual([
      [CAP, 1],
      [1, -1],
      [-1, 0],
      [0, CAP],
    ]);
  });

  it('turn around the direction of the next control point when one is at the end itself', () => {
    const { curves } = write(
      sceneOf({
        curves: [
          [0, 0, 0, 0, 10, 0, 10, 0],
          [10, 0, 10, 0, 10, 10, 10, 10],
        ],
      }),
    );
    expect(read(curves).map((record) => record.slice(9, 11))).toEqual([
      [CAP, 1],
      [1, CAP],
    ]);
  });

  it('meet over one without a length, which is not to be seen', () => {
    const { lines } = write(sceneOf({ curves: through([0, 0], [10, 0], [10, 0], [10, 10]) }));
    expect(read(lines).map((record) => record.slice(4))).toEqual([
      [0, CAP, 1, 3],
      [0, CAP, CAP, 0],
      [0, 1, CAP, 3],
    ]);
  });

  it('begin again behind a gap', () => {
    const curves = [...through([0, 0], [10, 0]), ...through([20, 0], [30, 0], [40, 0])];
    const { lines } = write(sceneOf({ curves }), { ...plain, dash: [5, 5] });
    expect(read(lines).map((record) => record.slice(4, 7))).toEqual([
      [0, CAP, CAP],
      [0, CAP, 0],
      [10, 0, CAP],
    ]);
  });

  it('know how long the edge is before them when it has dashes', () => {
    // A quarter of a circle with a radius of 100.
    const k = 100 * 0.5522847498;
    const curves = [
      ...through([-30, 0], [0, 0]),
      [0, 0, k, 0, 100, 100 - k, 100, 100],
      ...through([100, 100], [100, 200]),
    ];
    const scene = sceneOf({ curves });
    const dashed = write(scene, { ...plain, dash: [5, 5] });
    expect(read(dashed.curves)[0]?.[8]).toBe(30);
    expect(read(dashed.lines)[1]?.[4]).toBeCloseTo(30 + 50 * Math.PI, 0);
    expect(read(write(scene).lines)[1]?.[4]).toBe(0);
  });
});

describe('markers', () => {
  const scene = sceneOf({ curves: through([0, 0], [10, 0]) }, { curves: through([0, 5], [0, 15]) });

  it('have a place and a direction at each end', () => {
    const { markers } = write(scene, { ...plain, start: marker, end: marker });
    expect(read(markers)).toEqual([
      [0, 0, -1, 0, 4],
      [10, 0, 1, 0, 5],
      [0, 5, 0, -1, 4],
      [0, 15, 0, 1, 5],
    ]);
  });

  it('need another layout when an edge has more or fewer than before', () => {
    const one = { ...plain, end: marker };
    const data = write(scene, one);
    expect(data.write(scene, 0, plain, styles)).toBe(false);
    expect(data.write(scene, 0, { ...one, start: marker }, styles)).toBe(false);
    expect(data.write(scene, 1, { ...plain, start: marker }, styles)).toBe(true);
  });
});

it('has no records for a scene without edges', () => {
  const { lines, curves, markers } = write(sceneOf());
  expect([lines.count, curves.count, markers.count]).toEqual([0, 0, 0]);
});

it('has nothing to be seen for an edge without a line', () => {
  const { markers } = write(sceneOf({ curves: [] }), { ...plain, end: marker });
  expect(read(markers)[0]?.at(-1)).toBe(0);
  // One the canvas does not draw keeps its place.
  expect(read(write(sceneOf({ curves: through([0, 0], [1, 0]) }), null).curves)).toHaveLength(1);
});
