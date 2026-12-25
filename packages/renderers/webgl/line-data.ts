import type { EdgeScene } from '@wireloom/primitives';
import {
  ɵisStraight as isStraight,
  ɵplaceMarker as placeMarker,
  type ɵAppearance as Appearance,
} from '@wireloom/renderers/canvas';
import { Records } from './records';
import { CAP } from './shaders';
import { StyleTable } from './style-table';

/** As the canvas: a corner that is more pointed than this has no tip. It is the tangent of half the turn. */
const SHARPEST = Math.sqrt(4 ** 2 - 1);

/** Where the styles of an edge are in the table. */
export interface EdgeStyles {
  readonly line: number;
  readonly start: number;
  readonly end: number;
}

/** The records of an edge begin at these numbers, and those of the next one at the following ones. */
const makeStarts = (edges: number) => ({
  lines: new Uint32Array(edges + 1),
  curves: new Uint32Array(edges + 1),
  markers: new Uint32Array(edges + 1),
});

const zero = { x: 0, y: 0 };
type Vector = Readonly<{ x: number; y: number }>;

/** The numbers the graphics card draws a scene from. */
export class LineData {
  readonly styles = new StyleTable();
  /** Start, end, the length of the edge before it, the turns at both ends. */
  readonly lines = new Records(8);
  /** Four points, and the rest as for a line. */
  readonly curves = new Records(12);
  /** A point and a direction. */
  readonly markers = new Records(5);
  /** How far the most bent curve is from a line, as the bound for the number of its parts. */
  bend = 0;

  private starts = makeStarts(0);
  /** Which curves of the scene are lines here. It stays as it is until the next layout. */
  private straight = new Uint8Array(0);

  /**
   * Makes room for a scene. Every edge has to be written after it.
   *
   * @param scene - the edges
   * @param looks - what they look like
   */
  layOut({ edges, curves, first }: EdgeScene, looks: readonly (Appearance | null)[]): void {
    this.styles.clear();
    this.bend = 0;
    this.straight = new Uint8Array(curves.length / 8);
    const starts = makeStarts(edges.length);
    edges.forEach(({ type }, edge) => {
      const from = first[edge] ?? 0;
      const to = first[edge + 1] ?? 0;
      let lines = 0;
      // The only curve of a type that bends may be straight for a moment, while a node moves.
      if (to - from > 1 || type === 'straight') {
        for (let curve = from; curve < to; curve++) {
          if (!isStraight(curves, curve * 8)) continue;
          this.straight[curve] = 1;
          lines++;
        }
      }
      const look = looks[edge];
      starts.lines[edge + 1] = (starts.lines[edge] ?? 0) + lines;
      starts.curves[edge + 1] = (starts.curves[edge] ?? 0) + to - from - lines;
      starts.markers[edge + 1] = (starts.markers[edge] ?? 0) + (look?.start ? 1 : 0) + (look?.end ? 1 : 0);
    });
    this.starts = starts;
    this.lines.resize(starts.lines.at(-1) ?? 0);
    this.curves.resize(starts.curves.at(-1) ?? 0);
    this.markers.resize(starts.markers.at(-1) ?? 0);
  }

  /**
   * Writes an edge.
   *
   * @param scene - the edges
   * @param edge - which one
   * @param look - what it looks like
   * @param styles - where its styles are
   * @returns `false` when it does not fit in its place any more; then the scene needs a new layout
   */
  write(scene: EdgeScene, edge: number, look: Appearance | null, styles: EdgeStyles): boolean {
    return this.writeLine(scene, edge, look, styles.line) && this.writeMarkers(scene, edge, look, styles);
  }

  private writeLine({ curves, first }: EdgeScene, edge: number, look: Appearance | null, style: number): boolean {
    let line = this.starts.lines[edge] ?? 0;
    let curve = this.starts.curves[edge] ?? 0;
    const from = (first[edge] ?? 0) * 8;
    const to = (first[edge + 1] ?? 0) * 8;
    const isDashed = to - from > 8 && look !== null && look.dash.length > 0;
    let length = 0;
    /** The record before, which gets its end when it is known how the line goes on. */
    let before: { records: Records; record: number; numbers: number[]; direction: Vector; end: Vector } | undefined;
    for (let at = from; at < to; at += 8) {
      const isLine = this.straight[at / 8] === 1;
      if (isLine && !isStraight(curves, at)) return false;
      const [x = 0, y = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] = curves.subarray(at, at + 8);
      const records = isLine ? this.lines : this.curves;
      const record = isLine ? line++ : curve++;
      const points = isLine ? [x, y, x3, y3] : [x, y, x1, y1, x2, y2, x3, y3];
      const starts = firstOf([x1 - x, y1 - y], [x2 - x, y2 - y], [x3 - x, y3 - y]);
      if (starts === zero) {
        // A line without a length has no direction, so what is beside it meets as if it was not there.
        records.write(record, 0, [...points, 0, CAP, CAP]);
        continue;
      }
      if (!isLine) {
        this.bend = Math.max(this.bend, Math.hypot(x - 2 * x1 + x2, y - 2 * y1 + y2));
        this.bend = Math.max(this.bend, Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3));
      }
      // Behind a gap a new line begins, with its own dashes.
      const goesOn = before?.end.x === x && before.end.y === y;
      const turn = before && goesOn ? turnOf(before.direction, starts) : CAP;
      if (before && goesOn) {
        before.numbers[before.numbers.length - 1] = turn;
        before.records.write(before.record, style, before.numbers);
      }
      if (!goesOn) length = 0;
      const numbers = [...points, length, turn, CAP];
      records.write(record, style, numbers);
      if (isDashed) length += isLine ? Math.hypot(x3 - x, y3 - y) : lengthOf(curves, at);
      const direction = firstOf([x3 - x2, y3 - y2], [x3 - x1, y3 - y1], [x3 - x, y3 - y]);
      before = { records, record, numbers, direction, end: { x: x3, y: y3 } };
    }
    return true;
  }

  private writeMarkers(
    { curves, first }: EdgeScene,
    edge: number,
    look: Appearance | null,
    styles: EdgeStyles,
  ): boolean {
    let record = this.starts.markers[edge] ?? 0;
    const from = first[edge] ?? 0;
    const to = first[edge + 1] ?? 0;
    for (const atStart of [true, false]) {
      const marker = atStart ? look?.start : look?.end;
      if (!marker) continue;
      if (record === this.starts.markers[edge + 1]) return false;
      const { x, y, dx, dy } = placeMarker(marker, curves, from, to, atStart);
      this.markers.write(record++, from === to ? 0 : atStart ? styles.start : styles.end, [x, y, dx, dy]);
    }
    return record === this.starts.markers[edge + 1];
  }
}

/** The first of some vectors that has a length, as a unit vector. */
function firstOf(...vectors: readonly (readonly [x: number, y: number])[]): Vector {
  for (const [x, y] of vectors) {
    const length = Math.hypot(x, y);
    if (length > 0) return { x: x / length, y: y / length };
  }
  return zero;
}

/** The tangent of half the angle between two directions: how far the corner is out, in halves of the width. */
function turnOf(from: Vector, to: Vector): number {
  const turn = (from.x * to.y - from.y * to.x) / (1 + from.x * to.x + from.y * to.y);
  return Math.abs(turn) <= SHARPEST ? turn : 0;
}

/** The points and weights of the formula of Gauss, as in the shader. */
const GAUSS = [
  [0.1834346425, 0.3626837834],
  [0.5255324099, 0.3137066459],
  [0.7966664774, 0.2223810345],
  [0.9602898565, 0.1012285363],
] as const;

function lengthOf(curves: Float32Array, at: number): number {
  const speed = (t: number): number => {
    const u = 1 - t;
    const along = (axis: number): number => {
      const [a = 0, b = 0, c = 0, d = 0] = [0, 2, 4, 6].map((point) => curves[at + point + axis]);
      return 3 * (u * u * (b - a) + 2 * u * t * (c - b) + t * t * (d - c));
    };
    return Math.hypot(along(0), along(1));
  };
  return GAUSS.reduce((sum, [x, weight]) => sum + (weight / 2) * (speed((1 - x) / 2) + speed((1 + x) / 2)), 0);
}
