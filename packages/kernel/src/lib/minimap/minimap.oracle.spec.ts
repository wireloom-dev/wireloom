import { arbitraries, differential, geometry, viewport as upstream } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import type { CoordinateExtent, Rect, Viewport } from '../model/index.js';
import { getMiniMapView, panByMiniMap, zoomByMiniMap, type MiniMapMoveOptions } from './index.js';

// `XYMinimap` and the component that computes the view box need a DOM. What is here on the side of upstream is
// their arithmetic, line by line, on top of the functions of upstream and d3 that run in Node.

const side = fc.integer({ min: 1, max: 4000 });
const size = fc.record({ width: side, height: side });
const viewport = arbitraries.viewport();
const number = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const options = fc.record({
  scale: number(0.01, 100),
  size,
  minZoom: number(0.1, 1),
  maxZoom: number(1, 4),
  translateExtent: arbitraries.extent(),
  inversePan: fc.boolean(),
  zoomStep: number(0.1, 20),
});

// As in viewport.oracle.spec.ts: 1e-9 pixels and 1e-12 zoom, because the constraint of the kernel has the
// operations of d3 in another order. The oracle has one tolerance per test, so a zoom counts a thousandfold.
const moving = { tolerance: 1e-9, runs: 500 };
const weigh = ({ x, y, zoom }: Viewport): Viewport => ({ x, y, zoom: zoom * 1e3 });

type Transform = ReturnType<typeof upstream.viewportToTransform>;
const constrain = (
  transform: Transform,
  { size: { width, height }, translateExtent }: MiniMapMoveOptions,
): Viewport => {
  const pane: CoordinateExtent = [
    [0, 0],
    [width, height],
  ];
  return weigh(upstream.transformToViewport(upstream.constrain(transform, pane, translateExtent)));
};

describe('the minimap against upstream', () => {
  differential(
    'minimap.getMiniMapView',
    fc.record({
      nodes: fc.option(arbitraries.rect(), { nil: null }),
      viewport,
      size,
      minimap: fc.record({ width: fc.integer({ min: 10, max: 600 }), height: fc.integer({ min: 10, max: 600 }) }),
      offsetScale: fc.option(number(0, 50), { nil: undefined }),
    }),
    ({ nodes, viewport: at, size: pane, minimap, offsetScale }) =>
      getMiniMapView(nodes, at, pane, minimap, offsetScale),
    // MiniMap.tsx: the selector and the body of the component.
    ({ nodes, viewport: at, size: pane, minimap, offsetScale = 5 }) => {
      const transform = [at.x, at.y, at.zoom] as const;
      const viewBB: Rect = {
        x: -transform[0] / transform[2],
        y: -transform[1] / transform[2],
        width: pane.width / transform[2],
        height: pane.height / transform[2],
      };
      const boundingRect = nodes ? geometry.getBoundsOfRects(nodes, viewBB) : viewBB;
      const scaledWidth = boundingRect.width / minimap.width;
      const scaledHeight = boundingRect.height / minimap.height;
      const viewScale = Math.max(scaledWidth, scaledHeight);
      const viewWidth = viewScale * minimap.width;
      const viewHeight = viewScale * minimap.height;
      const offset = offsetScale * viewScale;
      const x = boundingRect.x - (viewWidth - boundingRect.width) / 2 - offset;
      const y = boundingRect.y - (viewHeight - boundingRect.height) / 2 - offset;
      const width = viewWidth + offset * 2;
      const height = viewHeight + offset * 2;
      return { viewBox: { x, y, width, height }, viewport: viewBB, scale: viewScale };
    },
    { runs: 1000 },
  );

  differential(
    'minimap.panByMiniMap',
    fc.record({ viewport, delta: arbitraries.position(), options }),
    ({ viewport: from, delta, options: given }) => weigh(panByMiniMap(from, delta, given)),
    // The `panHandler` of XYMinimap, and `setViewportConstrained` of XYPanZoom.
    ({ viewport: from, delta, options: given }) => {
      const transform = [from.x, from.y, from.zoom] as const;
      const moveScale = given.scale * Math.max(transform[2], Math.log(transform[2])) * (given.inversePan ? -1 : 1);
      const position = { x: transform[0] - delta.x * moveScale, y: transform[1] - delta.y * moveScale };
      return constrain(upstream.viewportToTransform({ ...position, zoom: transform[2] }), given);
    },
    moving,
  );

  differential(
    'minimap.zoomByMiniMap',
    fc.record({
      viewport,
      deltaY: number(-500, 500),
      deltaMode: fc.constantFrom(0, 1, 2),
      control: fc.boolean(),
      isMac: fc.boolean(),
      options,
    }),
    ({ viewport: from, deltaY, deltaMode, control, isMac, options: given }) => {
      const sample = { deltaY, deltaMode, modifiers: { shift: false, control, alt: false, meta: false } };
      return weigh(zoomByMiniMap(from, sample, given, isMac));
    },
    // The `zoomHandler` of XYMinimap, and `scaleTo` of d3-zoom from its parts that need no element.
    ({ viewport: from, deltaY, deltaMode, control, isMac, options: given }) => {
      const factor = control && isMac ? 10 : 1;
      const pinchDelta = -deltaY * (deltaMode === 1 ? 0.05 : deltaMode ? 1 : 0.002) * given.zoomStep;
      const nextZoom = from.zoom * Math.pow(2, pinchDelta * factor);
      const zoom = Math.max(given.minZoom, Math.min(given.maxZoom, nextZoom));
      const centre = { x: given.size.width / 2, y: given.size.height / 2 };
      const [x, y] = upstream.viewportToTransform(from).invert([centre.x, centre.y]);
      return constrain(upstream.zoomIdentity.translate(centre.x - x * zoom, centre.y - y * zoom).scale(zoom), given);
    },
    moving,
  );
});
