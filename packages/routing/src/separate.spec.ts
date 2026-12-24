import { Position } from '@wireloom/kernel';
import type { RouteObstacle } from './edge-router';
import { crossedBy, lineOf, segmentsOf } from './graphs.test-d';
import { Lanes, type Line } from './separate';
import type { Point } from './shapes';

/** A line from left to right. */
const line = (id: string, [from, ...rest]: readonly Point[], obstacles: readonly RouteObstacle[] = []): Line => {
  const to = rest.pop();
  if (!from || !to) throw new Error('A line has two ends.');
  return {
    id,
    ends: {
      sourceX: from.x,
      sourceY: from.y,
      sourcePosition: Position.Right,
      targetX: to.x,
      targetY: to.y,
      targetPosition: Position.Left,
    },
    corners: rest,
    obstacles,
  };
};
/** Down (or up) at `x`, from the left to the right. */
const step = (id: string, from: number, to: number, x = 200, obstacles: readonly RouteObstacle[] = []) =>
  line(
    id,
    [
      { x: 0, y: from },
      { x, y: from },
      { x, y: to },
      { x: 400, y: to },
    ],
    obstacles,
  );
/** Where a line crosses the middle between top and bottom. */
const at = (result: ReadonlyMap<string, readonly Point[]>, id: string): number | undefined =>
  segmentsOf(result.get(id) ?? []).find(([a, b]) => Math.min(a.y, b.y) < 150 && Math.max(a.y, b.y) > 150)?.[0].x;

/** The corners of lines beside each other. */
function separate(lines: readonly Line[], gap: number): Map<string, readonly Point[]> {
  const lanes = new Lanes(gap);
  for (const one of lines) lanes.set(one.id, one);
  const settled = lanes.settle();
  return new Map(lines.map(({ id, corners }) => [id, settled.get(id) ?? corners]));
}

describe('Lanes', () => {
  it('leaves lines alone that have space', () => {
    const lines = [step('a', 0, 100, 200), step('b', 200, 300, 200), step('c', 50, 150, 230)];
    const result = separate(lines, 10);
    for (const { id, corners } of lines) expect(result.get(id)).toBe(corners);
  });

  it('puts lines on the same place side by side around it, in the order with the fewest crossings', () => {
    const result = separate([step('a', 0, 300), step('b', 20, 320), step('c', 40, 340)], 10);
    // Down to the right: the lowest one turns first.
    expect(['a', 'b', 'c'].map((id) => at(result, id))).toEqual([210, 200, 190]);
    const up = separate([step('a', 300, 0), step('b', 320, 20), step('c', 340, 40)], 10);
    expect(['a', 'b', 'c'].map((id) => at(up, id))).toEqual([190, 200, 210]);
  });

  it('keeps a straight edge straight and leads the other one around it', () => {
    const ends = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
    ];
    const result = separate([line('a', ends), line('b', ends)], 10);
    const [straight, other] = [result.get('b'), result.get('a')];
    expect(straight).toEqual([]);
    expect(other).toEqual([
      { x: 20, y: 0 },
      { x: 20, y: -10 },
      { x: 380, y: -10 },
      { x: 380, y: 0 },
    ]);
  });

  it('moves closer together where the nodes leave less space, and never into one', () => {
    const nodes = [
      { id: 'left', x: 100, y: 100, width: 92, height: 100 },
      { id: 'right', x: 208, y: 100, width: 92, height: 100 },
    ];
    const lines = ['a', 'b', 'c', 'd'].map((id, index) => step(id, index * 5, 300 + index * 5, 200, nodes));
    const result = separate(lines, 10);
    const places = lines.map(({ id }) => at(result, id) ?? NaN).sort((a, b) => a - b);
    expect(places.slice(1).map((place, index) => place - (places[index] ?? NaN))).toEqual([2.5, 2.5, 2.5]);
    for (const one of lines) expect(crossedBy(lineOf(one.ends, result.get(one.id) ?? []), nodes)).toEqual([]);
  });

  it('leaves a line with slanting stretches as it is', () => {
    const slanting = line('a', [
      { x: 0, y: 0 },
      { x: 200, y: 50 },
      { x: 400, y: 0 },
    ]);
    expect(separate([slanting, step('b', 0, 100)], 10).get('a')).toBe(slanting.corners);
  });
});
