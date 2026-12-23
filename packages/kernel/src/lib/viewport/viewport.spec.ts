import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { pointToRendererPoint, rectToBox, rectToRendererRect } from '../geometry/index.js';
import {
  defaults,
  infiniteExtent,
  type CoordinateExtent,
  type InternalNode,
  type ModifierKeys,
  type NodeBase,
  type Padding,
  type Viewport,
  type XYPosition,
} from '../model/index.js';
import { arbitraries, checkProperty } from '../testing/property.js';
import {
  calcAutoPan,
  constrain,
  constrainAutoPan,
  createViewportTransition,
  easeCubicInOut,
  fitViewport,
  getViewportForBounds,
  getViewportForCenter,
  interpolateZoom,
  placeAt,
  scaleBy,
  scaleTo,
  translateBy,
  wheelDelta,
  wheelPanDelta,
  wheelZoomFactor,
  type ViewportConstraints,
} from './index.js';

const size = { width: 800, height: 600 };
const free: ViewportConstraints = { size, minZoom: 0.1, maxZoom: 10, translateExtent: infiniteExtent };
const box: CoordinateExtent = [
  [0, 0],
  [2000, 1000],
];
const boxed: ViewportConstraints = { ...free, translateExtent: box };
const origin: Viewport = { x: 0, y: 0, zoom: 1 };

const coordinate = fc.double({ min: -1e4, max: 1e4, noNaN: true });
const point = fc.record({ x: coordinate, y: coordinate });
const zoom = fc.double({ min: 0.1, max: 10, noNaN: true });
const viewport = fc.record({ x: coordinate, y: coordinate, zoom });

const flowPoint = (at: Viewport, screen: XYPosition): XYPosition => pointToRendererPoint(screen, [at.x, at.y, at.zoom]);
const visible = (at: Viewport) => rectToBox(rectToRendererRect({ x: 0, y: 0, ...size }, [at.x, at.y, at.zoom]));

/** Both points are the same place on the screen, to a millionth of a pixel. */
function expectSamePlace(actual: XYPosition, expected: XYPosition, at: Viewport): void {
  expect(Math.abs(actual.x - expected.x) * at.zoom).toBeLessThan(1e-6);
  expect(Math.abs(actual.y - expected.y) * at.zoom).toBeLessThan(1e-6);
}

/** Along each axis the pane lies in the extent, or it is larger and the extent is centred. */
function expectInside(at: Viewport, [[left, top], [right, bottom]]: CoordinateExtent): void {
  const { x, y, x2, y2 } = visible(at);
  const axes = [
    { start: x - left, end: right - x2 },
    { start: y - top, end: bottom - y2 },
  ];
  for (const { start, end } of axes) {
    if (start + end >= 0) expect(Math.min(start, end)).toBeGreaterThan(-1e-6);
    else expect(start).toBeCloseTo(end, 6);
  }
}

describe('constrain', () => {
  it('clamps the zoom without moving the viewport', () => {
    const { minZoom, maxZoom, translateExtent } = free;
    expect(constrain({ x: 7, y: 8, zoom: 50 }, size, minZoom, maxZoom, translateExtent)).toEqual({
      x: 7,
      y: 8,
      zoom: 10,
    });
  });

  it('pushes the viewport back from each side of the extent', () => {
    expect(constrain({ x: 50, y: 60, zoom: 1 }, size, 0.1, 10, box)).toEqual(origin);
    expect(constrain({ x: -5000, y: -5000, zoom: 1 }, size, 0.1, 10, box)).toEqual({ x: -1200, y: -400, zoom: 1 });
  });

  it('centres an extent smaller than the pane', () => {
    expect(constrain({ x: 0, y: 0, zoom: 0.25 }, size, 0.1, 10, box)).toEqual({ x: 150, y: 175, zoom: 0.25 });
  });

  it('returns the viewport itself when it is inside', () => {
    const inside = { x: -100, y: -100, zoom: 1 };
    expect(constrain(inside, size, 0.1, 10, box)).toBe(inside);
  });
});

describe('panning', () => {
  it('moves by screen pixels, whatever the zoom', () => {
    expect(translateBy({ x: 1, y: 2, zoom: 4 }, { x: 10, y: -20 }, free)).toEqual({ x: 11, y: -18, zoom: 4 });
  });

  it('never leaves the translate extent', () =>
    checkProperty(
      fc.property(viewport, point, (from, delta) => {
        expectInside(translateBy(from, delta, boxed), box);
      }),
    ));

  it('keeps a zoom that a program has set outside the limits', () => {
    expect(translateBy({ x: 0, y: 0, zoom: 20 }, { x: 1, y: 0 }, free)).toEqual({ x: 1, y: 0, zoom: 20 });
    expect(translateBy({ x: 0, y: 0, zoom: 0.01 }, { x: 0, y: 1 }, free)).toEqual({ x: 0, y: 1, zoom: 0.01 });
  });

  it('returns the viewport itself when nothing moves', () => {
    expect(translateBy(origin, { x: 0, y: 0 }, free)).toBe(origin);
    expect(translateBy(origin, { x: 100, y: 0 }, boxed)).toEqual(origin);
  });
});

describe('zooming', () => {
  it('keeps the point on the screen at every zoom inside the limits', () =>
    checkProperty(
      fc.property(viewport, zoom, point, (from, to, screen) => {
        const next = scaleTo(from, to, free, screen);
        expect(next.zoom).toBe(to);
        expectSamePlace(flowPoint(next, screen), flowPoint(from, screen), next);
      }),
    ));

  it('uses the centre of the pane without a point', () => {
    expect(scaleTo(origin, 2, free)).toEqual({ x: -400, y: -300, zoom: 2 });
    expect(scaleBy(origin, 2, free)).toEqual(scaleTo(origin, 2, free, { x: 400, y: 300 }));
  });

  it('stops at the limits, with the point still in place', () => {
    expect(scaleBy(origin, 100, free, { x: 10, y: 10 })).toEqual({ x: -90, y: -90, zoom: 10 });
    expect(scaleTo(origin, 0, free, { x: 10, y: 10 })).toEqual({ x: 9, y: 9, zoom: 0.1 });
  });

  it('never leaves the translate extent', () =>
    checkProperty(
      fc.property(viewport, zoom, point, (from, to, screen) => {
        expectInside(scaleTo(from, to, boxed, screen), box);
      }),
    ));

  it('returns the viewport itself when the zoom stays', () => {
    const from = { x: 0.1, y: 0.7, zoom: 0.3 };
    expect(scaleTo(from, 0.3, free, { x: 13, y: 17 })).toBe(from);
  });

  it('places a grabbed flow point under the pointer', () => {
    const next = placeAt(origin, 2, { x: 100, y: 50 }, { x: 30, y: 20 });
    expect(next).toEqual({ x: 40, y: 10, zoom: 2 });
    expect(placeAt(next, 2, { x: 100, y: 50 }, { x: 30, y: 20 })).toBe(next);
    expect(placeAt(next, 2, { x: 100, y: 51 }, { x: 30, y: 20 })).not.toBe(next);
  });
});

describe('fitting', () => {
  const bounds = { x: 0, y: 0, width: 100, height: 100 };
  const fit = (padding?: Padding) => getViewportForBounds(bounds, 200, 200, 0, 10, padding);

  it('reads padding as pixels, a percentage, and per side or axis', () => {
    expect(fit()).toEqual({ x: 0, y: 0, zoom: 2 });
    expect(fit(50)).toEqual({ x: 50, y: 50, zoom: 1 });
    expect(fit('50px')).toEqual(fit(50));
    expect(fit('25%')).toEqual(fit(50));
    expect(fit({ x: 50 })).toEqual({ x: 50, y: 50, zoom: 1 });
    expect(fit({ left: '100px' })).toEqual({ x: 100, y: 50, zoom: 1 });
    expect(fit({ y: 10, top: '50%', right: 0 })).toEqual({ x: 55, y: 100, zoom: 0.9 });
  });

  it.each(['px', '%', '10em'])('counts %j as no padding', (padding) => {
    expect(fit(padding as Padding)).toEqual(fit(0));
  });

  const node = (id: string, x: number, fields: Partial<NodeBase> = {}): [string, InternalNode<NodeBase>] => {
    const { measured = { width: 100, height: 100 }, ...user } = fields;
    const userNode: NodeBase = { id, position: { x, y: 0 }, data: {}, ...user };
    return [
      id,
      { ...userNode, measured, internals: { positionAbsolute: { x, y: 0 }, z: 0, userNode, isParent: false } },
    ];
  };
  const limits = { size, minZoom: 0.01, maxZoom: 10 };
  const nodes = new Map([node('a', 0), node('b', 1000), node('hidden', 5000, { hidden: true })]);
  const target = (width: number, padding: Padding = '5%') =>
    getViewportForBounds({ x: 0, y: 0, width, height: 100 }, 800, 600, 0.01, 10, padding);

  it('fits the visible nodes with a padding of 5% unless told otherwise', () => {
    expect(defaults.fitViewPadding).toBe('5%');
    expect(fitViewport(nodes, limits)).toEqual(target(1100));
    expect(fitViewport(nodes, limits, { padding: 0 })).toEqual(target(1100, 0));
  });

  it('fits only the nodes it is given', () => {
    expect(fitViewport(nodes, limits, { nodes: [{ id: 'a' }, { id: 'hidden' }] })).toEqual(target(100));
  });

  it('includes hidden nodes on request, with any size they have', () => {
    expect(fitViewport(nodes, limits, { includeHiddenNodes: true })).toEqual(target(5100));
    const declared = new Map([node('a', 0, { hidden: true, measured: {}, initialWidth: 300, height: 100 })]);
    expect(fitViewport(declared, limits)).toBeNull();
    expect(fitViewport(declared, limits, { includeHiddenNodes: true })).toEqual(target(300));
  });

  it('lets the zoom limits of the options win', () => {
    expect(fitViewport(nodes, limits, { maxZoom: 0.2 })?.zoom).toBe(0.2);
    expect(fitViewport(nodes, limits, { minZoom: 3 })?.zoom).toBe(3);
  });

  it('has no answer when there is nothing to show', () => {
    expect(fitViewport(new Map(), limits)).toBeNull();
    expect(fitViewport(nodes, limits, { nodes: [] })).toBeNull();
    expect(fitViewport(new Map([node('a', 0, { measured: { width: 0, height: 9 } })]), limits)).toBeNull();
    expect(fitViewport(new Map([node('a', 0, { measured: { width: 9 } })]), limits)).toBeNull();
  });

  // The formula of `setCenter` in the React store at the pin: half the pane minus the scaled point.
  it('centres a flow position as setCenter does', () => {
    expect(getViewportForCenter({ x: 100, y: 50 }, 2, size)).toEqual({ x: 200, y: 200, zoom: 2 });
    return checkProperty(
      fc.property(point, zoom, (position, to) => {
        const next = getViewportForCenter(position, to, size);
        expectSamePlace(flowPoint(next, { x: 400, y: 300 }), position, next);
      }),
    );
  });
});

describe('auto-pan', () => {
  it('has the upstream speed of 15 at a distance of 40', () => {
    expect(calcAutoPan({ x: 0, y: 600 }, size)).toEqual([15, -15]);
    expect(calcAutoPan({ x: 20, y: 580 }, size)).toEqual([7.5, -7.5]);
    expect(calcAutoPan({ x: -500, y: 300 }, size)).toEqual([15, 0]);
  });

  it('is zero while the pointer is further than the distance from every edge', () => {
    const distance = fc.integer({ min: 1, max: 300 });
    return checkProperty(
      fc.property(distance, fc.double({ min: 0, max: 1, noNaN: true }), (from, share) => {
        const inside = (side: number) => from + share * (side - 2 * from);
        const pointer = { x: inside(size.width), y: inside(size.height) };
        expect(calcAutoPan(pointer, size, 15, from)).toEqual([0, 0]);
      }),
    );
  });

  // Upstream keeps this rule inside XYDrag; the cases follow parent-extent-autopan.spec.ts.
  const parent: CoordinateExtent = [
    [0, 0],
    [200, 200],
  ];
  const child = (x: number, y: number, extent?: CoordinateExtent) => ({
    positionAbsolute: { x, y },
    dimensions: { width: 50, height: 50 },
    extent,
  });

  it.each([
    ['right', child(150, 100, parent), [-5, -6], [0, -6]],
    ['bottom', child(100, 150, parent), [-5, -6], [-5, 0]],
    ['left', child(0, 100, parent), [5, 6], [0, 6]],
    ['top', child(100, 0, parent), [5, 6], [5, 0]],
    ['left, moving away from it', child(0, 100, parent), [-5, 0], [-5, 0]],
  ] as const)('stops along the axis of a child at the %s of its extent', (_, node, movement, expected) => {
    expect(constrainAutoPan(movement, [node])).toEqual(expected);
  });

  it('stops altogether in a corner', () => {
    expect(constrainAutoPan([5, 6], [child(0, 0, parent)])).toEqual([0, 0]);
  });

  it('goes on while any dragged node can still move', () => {
    const nodes = [child(0, 0, parent), child(0, 100, parent), child(100, 0, parent), child(0, 0, parent)];
    expect(constrainAutoPan([5, 6], nodes)).toEqual([5, 6]);
  });

  it('goes on for a node without an extent', () => {
    expect(constrainAutoPan([5, 6], [child(0, 0, parent), child(0, 0)])).toEqual([5, 6]);
  });
});

describe('transitions', () => {
  const from = { x: 10, y: 20, zoom: 0.5 };
  const to = { x: -3000, y: 400, zoom: 3 };

  it('returns exactly the given viewports at both ends', () =>
    checkProperty(
      fc.property(arbitraries.viewport, arbitraries.viewport, zoom, (start, end, duration) => {
        const transition = createViewportTransition(start, end, { size, duration });
        expect(transition.duration).toBe(duration);
        expect(transition.at(0)).toBe(start);
        expect(transition.at(-1)).toBe(start);
        expect(transition.at(duration)).toBe(end);
        expect(transition.at(duration + 1)).toBe(end);
      }),
    ));

  it.each([undefined, 0, -100, NaN])('is a jump with a duration of %s', (duration) => {
    const transition = createViewportTransition(from, to, { size, duration });
    expect(transition.duration).toBe(0);
    expect(transition.at(0)).toBe(to);
  });

  it('zooms out on the way when smooth, and never when linear', () => {
    const near = { x: 0, y: 0, zoom: 1 };
    const far = { x: -8000, y: 0, zoom: 1 };
    const halfway = (interpolate: 'smooth' | 'linear') =>
      createViewportTransition(near, far, { size, duration: 100, interpolate }).at(50);
    expect(halfway('smooth').zoom).toBeLessThan(0.5);
    expect(halfway('linear')).toEqual({ x: -4000, y: 0, zoom: 1 });
  });

  it('eases with the cubic in-out curve unless told otherwise', () => {
    const options = { size, duration: 100, interpolate: 'linear' } as const;
    const eased = createViewportTransition(from, to, options);
    const plain = createViewportTransition(from, to, { ...options, ease: (t) => t });
    expect(eased.at(25)).toEqual(plain.at(6.25));
    expect([0, 0.25, 0.5, 0.75, 1].map(easeCubicInOut)).toEqual([0, 0.0625, 0.5, 0.9375, 1]);
  });

  it('keeps the point it is centred on when only the zoom changes around it', () => {
    const around = { x: 100, y: 70 };
    const end = scaleTo(from, 4, free, around);
    const { at } = createViewportTransition(from, end, { size, duration: 100, point: around });
    for (const elapsed of [10, 50, 90]) {
      const frame = at(elapsed);
      expectSamePlace(flowPoint(frame, around), flowPoint(from, around), frame);
    }
  });

  it('has frames for a pane without a size', () => {
    const { at } = createViewportTransition(from, to, { size: { width: 0, height: 0 }, duration: 100 });
    expect(Object.values(at(50)).every(Number.isFinite)).toBe(true);
  });

  it('is right where the formula of d3 loses its digits: a large zoom, hardly a move', () => {
    const [x, , width] = interpolateZoom([0, 0, 1], [1e-5, 0, 1e4])(0.5);
    expect(width).toBeCloseTo(100, 6);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(1e-5);
  });
});

describe('wheel', () => {
  const keys = (held: Partial<ModifierKeys> = {}): ModifierKeys => ({
    shift: false,
    control: false,
    alt: false,
    meta: false,
    ...held,
  });
  const wheel = (deltaX: number, deltaY: number, deltaMode = 0, held?: Partial<ModifierKeys>) => ({
    deltaX,
    deltaY,
    deltaMode,
    modifiers: keys(held),
  });

  // The numbers of `wheelDelta` in xypanzoom/utils.ts at the pin.
  it.each([
    ['pixels', wheel(0, 100), false, -0.2],
    ['lines', wheel(0, 3, 1), false, -0.15],
    ['pages', wheel(0, -1, 2), false, 1],
    ['control on macOS, a pinch', wheel(0, 10, 0, { control: true }), true, -0.2],
    ['control elsewhere', wheel(0, 10, 0, { control: true }), false, -0.02],
    ['no control on macOS', wheel(0, 10), true, -0.02],
  ])('zooms by two to the power of the delta: %s', (_, sample, isMac, exponent) => {
    expect(wheelDelta(sample, isMac)).toBeCloseTo(exponent, 12);
    expect(wheelZoomFactor(sample, isMac)).toBeCloseTo(2 ** exponent, 12);
  });

  // The numbers of `createPanOnScrollHandler` in xypanzoom/eventhandler.ts at the pin.
  it.each([
    ['pixels as they are', wheel(3, 4), 'free', false, [3, 4]],
    ['lines times 20', wheel(3, 4, 1), 'free', false, [60, 80]],
    ['pages as they are', wheel(3, 4, 2), 'free', false, [3, 4]],
    ['vertical only', wheel(3, 4), 'vertical', false, [0, 4]],
    ['horizontal only', wheel(3, 4), 'horizontal', false, [3, 0]],
    ['shift turns the wheel', wheel(0, 4, 1, { shift: true }), 'free', false, [80, 0]],
    ['shift turns the wheel when horizontal', wheel(0, 4, 0, { shift: true }), 'horizontal', false, [4, 0]],
    ['shift changes nothing when vertical', wheel(0, 4, 0, { shift: true }), 'vertical', false, [0, 4]],
    ['shift is left to macOS', wheel(3, 4, 0, { shift: true }), 'free', true, [3, 4]],
  ] as const)('pans on scroll: %s', (_, sample, mode, isMac, [x, y]) => {
    expect(wheelPanDelta(sample, mode, isMac)).toEqual({ x, y });
  });
});
