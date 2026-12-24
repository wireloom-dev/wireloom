import { describe, expect, it } from 'vitest';

import type { CoordinateExtent, ModifierKeys } from '../model/index.js';
import { getMiniMapView, panByMiniMap, zoomByMiniMap, type MiniMapMoveOptions } from './index.js';

const everywhere: CoordinateExtent = [
  [-Infinity, -Infinity],
  [Infinity, Infinity],
];
const options: MiniMapMoveOptions = {
  scale: 10,
  size: { width: 800, height: 600 },
  minZoom: 0.5,
  maxZoom: 2,
  translateExtent: everywhere,
};
const minimap = { width: 200, height: 150 };

describe('getMiniMapView', () => {
  it('covers the nodes and the viewport, with the padding times the scale on each side', () => {
    const nodes = { x: 0, y: 0, width: 2000, height: 300 };
    expect(getMiniMapView(nodes, { x: 0, y: 0, zoom: 1 }, options.size, minimap)).toEqual({
      // 2000 wide on 200 pixels; the height of 1500 is centred around the 600 of the viewport.
      viewBox: { x: -50, y: -500, width: 2100, height: 1600 },
      viewport: { x: 0, y: 0, width: 800, height: 600 },
      scale: 10,
    });
  });

  it('is the viewport alone without nodes, and takes the padding it is given', () => {
    const { viewBox, viewport, scale } = getMiniMapView(
      null,
      { x: -400, y: 200, zoom: 2 },
      options.size,
      { width: 100, height: 75 },
      0,
    );
    expect(viewport).toEqual({ x: 200, y: -100, width: 400, height: 300 });
    expect(viewBox).toEqual(viewport);
    expect(scale).toBe(4);
  });

  it('has a number everywhere before the pane has a size', () => {
    expect(getMiniMapView(null, { x: 0, y: 0, zoom: 1 }, { width: 0, height: 0 }, minimap).viewBox).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
  });
});

describe('panByMiniMap', () => {
  const from = { x: 0, y: 0, zoom: 2 };

  it('moves the viewport by the pointer, in flow units and against the canvas', () => {
    expect(panByMiniMap(from, { x: 3, y: -1 }, options)).toEqual({ x: -60, y: 20, zoom: 2 });
    expect(panByMiniMap(from, { x: 3, y: -1 }, { ...options, inversePan: true })).toEqual({ x: 60, y: -20, zoom: 2 });
  });

  it('stays inside the translate extent', () => {
    const translateExtent: CoordinateExtent = [
      [0, 0],
      [1000, 1000],
    ];
    expect(panByMiniMap(from, { x: 500, y: 0 }, { ...options, translateExtent })).toEqual({ x: -1200, y: 0, zoom: 2 });
  });

  it('leaves the viewport alone when the pointer has not moved', () => {
    expect(panByMiniMap(from, { x: 0, y: 0 }, options)).toBe(from);
  });
});

describe('zoomByMiniMap', () => {
  const none: ModifierKeys = { shift: false, control: false, alt: false, meta: false };
  const from = { x: 0, y: 0, zoom: 1 };
  const wheel = (deltaY: number, modifiers = none) => ({ deltaY, deltaMode: 0, modifiers });

  it('zooms around the centre of the pane by the wheel and the step', () => {
    // 500 pixels are one power of two.
    expect(zoomByMiniMap(from, wheel(-500), options, false)).toEqual({ x: -400, y: -300, zoom: 2 });
    expect(zoomByMiniMap(from, wheel(-50), { ...options, zoomStep: 5 }, false).zoom).toBeCloseTo(Math.SQRT2, 12);
  });

  it('stays between the smallest and the largest zoom', () => {
    expect(zoomByMiniMap(from, wheel(-5000), options, false).zoom).toBe(2);
    expect(zoomByMiniMap(from, wheel(5000), options, false).zoom).toBe(0.5);
    expect(zoomByMiniMap(from, wheel(0), options, false)).toBe(from);
  });

  it('takes a wheel with the control key for a pinch on macOS only', () => {
    const pinch = wheel(-50, { ...none, control: true });
    expect(zoomByMiniMap(from, pinch, options, true).zoom).toBe(2);
    expect(zoomByMiniMap(from, pinch, options, false).zoom).toBeCloseTo(2 ** 0.1, 12);
  });
});
