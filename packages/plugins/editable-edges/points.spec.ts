import * as fc from 'fast-check';
import { edgePaths } from '@wireloom/kernel';
import { editableEdgePaths } from './paths';
import { carryPoints, insertPoint, middleOf, movePoint, nearestOn, piecesOf, removePoint, widestGap } from './points';

const before = { sourceX: 0, sourceY: 0, targetX: 300, targetY: 0 };
const near = { x: 50, y: 40 };
const far = { x: 260, y: -30 };
const middle = { x: 150, y: 80 };

describe('carryPoints', () => {
  it.each([
    ['no end moves', {}, [near, middle, far]],
    ['the source moves', { sourceX: 10, sourceY: 20 }, [{ x: 60, y: 60 }, { x: 160, y: 100 }, far]],
    ['the target moves', { targetX: 310, targetY: 20 }, [near, middle, { x: 270, y: -10 }]],
    [
      'both ends move together',
      { sourceX: 10, sourceY: 20, targetX: 310, targetY: 20 },
      [
        { x: 60, y: 60 },
        { x: 160, y: 100 },
        { x: 270, y: -10 },
      ],
    ],
    [
      'the ends move apart',
      { sourceX: -100, targetX: 400 },
      [
        { x: -50, y: 40 },
        { x: 50, y: 80 },
        { x: 360, y: -30 },
      ],
    ],
    [
      'the edge is reconnected to a node far away',
      { targetX: -900, targetY: 700 },
      [near, middle, { x: -940, y: 670 }],
    ],
    [
      'the ends change places',
      { sourceX: 300, targetX: 0 },
      [
        { x: 350, y: 40 },
        { x: 450, y: 80 },
        { x: -40, y: -30 },
      ],
    ],
  ])('when %s, each point keeps its offset from the nearer end, the source of two as near', (_, change, expected) => {
    expect(carryPoints([near, middle, far], before, { ...before, ...change })).toEqual(expected);
  });

  it('returns the points themselves when there is nothing to do', () => {
    const points = [near];
    expect(carryPoints(points, before, { ...before })).toBe(points);
    expect(carryPoints([], before, { ...before, sourceX: 5 })).toEqual([]);
  });

  it('moves every point along when the whole edge moves', async () => {
    const coordinate = fc.integer({ min: -1000, max: 1000 });
    const point = fc.record({ x: coordinate, y: coordinate });
    await fc.assert(
      fc.property(fc.array(point), point, point, point, (points, source, target, by) => {
        const ends = { sourceX: source.x, sourceY: source.y, targetX: target.x, targetY: target.y };
        const after = {
          sourceX: source.x + by.x,
          sourceY: source.y + by.y,
          targetX: target.x + by.x,
          targetY: target.y + by.y,
        };
        expect(carryPoints(points, ends, after)).toEqual(points.map(({ x, y }) => ({ x: x + by.x, y: y + by.y })));
      }),
      { seed: 415 },
    );
  });
});

describe('the list of points', () => {
  it('gets, moves and loses one without being changed', () => {
    const points = Object.freeze([near, far]);
    expect(insertPoint(points, 1, middle)).toEqual([near, middle, far]);
    expect(insertPoint(points, 2, middle)).toEqual([near, far, middle]);
    expect(movePoint(points, 1, middle)).toEqual([near, middle]);
    expect(removePoint(points, 0)).toEqual([far]);
  });
});

describe('the pieces of a line', () => {
  const ends = { ...before, sourcePosition: 'right', targetPosition: 'left' } as Parameters<
    typeof edgePaths.default
  >[0];

  it.each(Object.entries(editableEdgePaths))('end at the control points: %s', (_, path) => {
    const points = [near, middle, far];
    const pieces = piecesOf(path({ ...ends, points })[0], before, points);
    expect(pieces).toHaveLength(4);
    expect(pieces.map((piece) => piece.split(' C')[0])).toEqual(['M0 0', 'M50 40', 'M150 80', 'M260 -30']);
    // A place on the line is found in the piece it is on.
    for (const [index, piece] of pieces.entries()) expect(nearestOn(pieces, middleOf(piece)).index).toBe(index);
  });

  it('are a point between two control points at one place, and at an end', () => {
    const points = [{ x: 0, y: 0 }, near, near, { x: 300, y: 0 }];
    const pieces = piecesOf(editableEdgePaths['editable-linear']({ ...ends, points })[0], before, points);
    expect(pieces.map((piece) => piece.includes('C'))).toEqual([false, true, false, true, false]);
    expect(middleOf(pieces[2] ?? '')).toEqual(near);
  });

  it('are the whole line for a path function that ignores the points, and points for one nobody can read', () => {
    const ignoring = piecesOf(edgePaths.default(ends)[0], before, [near]);
    expect(ignoring[0]).toContain('C');
    expect(ignoring[1]).toBe('M50 40');
    expect(piecesOf('M0,0 a5,5 0 0 1 9,9', before, [near])).toEqual(['M0 0', 'M50 40']);
  });
});

describe('widestGap', () => {
  it.each([
    [[], 0],
    [[near], 1],
    [[far], 0],
    [[near, far], 1],
  ])('of %j is %i', (points, index) => {
    expect(widestGap(before, points)).toBe(index);
  });
});
