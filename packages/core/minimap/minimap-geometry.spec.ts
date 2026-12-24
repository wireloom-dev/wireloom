import { getMiniMapView, type MiniMapView } from '@wireloom/kernel';
import { flowPositionAt, maskPath } from './minimap-geometry';

const view: MiniMapView = {
  viewBox: { x: 10, y: 20, width: 100, height: 50 },
  viewport: { x: 30, y: 40, width: 20, height: 10 },
  scale: 1,
};

describe('maskPath', () => {
  it('is a rectangle beyond the view box with a hole where the viewport is, as upstream', () => {
    expect(maskPath(view, 5, 0)).toBe('M5,15h110v60h-110z M30,40h20v10h-20z');
  });

  it('rounds the corners of the hole, up to half of its shorter side', () => {
    const corners = (r: number, across: number, along: number) =>
      `M5,15h110v60h-110z M${String(30 + r)},40h${String(across)}a${String(r)},${String(r)} 0 0 1 ${String(r)},${String(r)}` +
      `v${String(along)}a${String(r)},${String(r)} 0 0 1 ${String(-r)},${String(r)}` +
      `h${String(-across)}a${String(r)},${String(r)} 0 0 1 ${String(-r)},${String(-r)}` +
      `v${String(-along)}a${String(r)},${String(r)} 0 0 1 ${String(r)},${String(-r)}z`;
    expect(maskPath(view, 5, 2)).toBe(corners(2, 16, 6));
    expect(maskPath(view, 5, 99)).toBe(corners(5, 10, 0));
  });
});

describe('flowPositionAt', () => {
  it('follows the browser, which centres a view box of another shape', () => {
    const size = { width: 200, height: 200 };
    expect(flowPositionAt({ x: 0, y: 100 }, size, view)).toEqual({ x: 10, y: 45 });
    expect(flowPositionAt({ x: 200, y: 50 }, size, view)).toEqual({ x: 110, y: 20 });
  });

  it('gives the corner of the viewport for its place on the minimap', () => {
    const real = getMiniMapView(
      { x: 0, y: 0, width: 2000, height: 300 },
      { x: 0, y: 0, zoom: 1 },
      { width: 800, height: 600 },
      { width: 200, height: 150 },
    );
    // 2100 by 1600 in 200 by 150: the height decides, with 32/3 flow units per pixel.
    const point = { x: 100 - 1000 / (1600 / 150), y: 500 / (1600 / 150) };
    const { x, y } = flowPositionAt(point, { width: 200, height: 150 }, real);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(0, 9);
  });
});
