import { arbitraries, differential, drag, viewport as upstream } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import { defaults } from '../model/index.js';
import type {
  CoordinateExtent,
  InternalNode,
  NodeBase,
  Padding,
  PaddingWithUnit,
  Viewport,
  XYPosition,
} from '../model/index.js';
import * as kernel from './index.js';

// Not here, for want of an upstream function that runs in Node: the wheel functions (upstream takes a DOM
// event and asks the browser for the platform), `constrainAutoPan` (inside `XYDrag`),
// `getViewportForCenter` (inside the React store) and the easing (not exported). Their tests are in
// viewport.spec.ts.

type UpstreamTransform = ReturnType<typeof upstream.viewportToTransform>;

// The tolerances of the WP-015 ADR: 1e-9 pixels, 1e-12 zoom. The oracle has one per test, so a zoom counts
// a thousandfold. The operations are d3's in another order, so rounding differs.
const options = { tolerance: 1e-9, runs: 500 };
const weigh = ({ x, y, zoom }: Viewport): Viewport => ({ x, y, zoom: zoom * 1e3 });
const theirs = (transform: UpstreamTransform): Viewport => weigh(upstream.transformToViewport(transform));

const side = fc.integer({ min: 1, max: 4000 });
const size = fc.record({ width: side, height: side });
const factor = fc.double({ min: 0.1, max: 10, noNaN: true });
const constraints = fc.record({
  size,
  minZoom: fc.double({ min: 0.1, max: 1, noNaN: true }),
  maxZoom: fc.double({ min: 1, max: 4, noNaN: true }),
  translateExtent: arbitraries.extent(),
});
type Constraints = kernel.ViewportConstraints;
const viewport = arbitraries.viewport();
// `panBy` returns early for no movement; `translateBy` of d3-zoom, and ours, still constrain.
const delta = arbitraries.position().filter(({ x, y }) => x !== 0 || y !== 0);
const point = fc.option(arbitraries.position(), { nil: undefined });

const paneOf = ({ size: { width, height } }: Pick<Constraints, 'size'>): CoordinateExtent => [
  [0, 0],
  [width, height],
];
const clampZoom = (zoom: number, { minZoom, maxZoom }: Constraints): number =>
  Math.max(minZoom, Math.min(maxZoom, zoom));
const constrainUpstream = (transform: UpstreamTransform, limits: Constraints): UpstreamTransform =>
  upstream.constrain(transform, paneOf(limits), limits.translateExtent);

/** `scaleTo` of d3-zoom, which needs an element, from the parts of d3 that do not. */
function scaleUpstream(
  from: Viewport,
  zoom: number,
  limits: Constraints,
  screen = { x: limits.size.width / 2, y: limits.size.height / 2 },
): Viewport {
  const next = clampZoom(zoom, limits);
  const [x, y] = upstream.viewportToTransform(from).invert([screen.x, screen.y]);
  const scaled = upstream.zoomIdentity.translate(screen.x - x * next, screen.y - y * next).scale(next);
  return theirs(constrainUpstream(scaled, limits));
}

describe('viewport against upstream', () => {
  differential(
    'viewport.kernel.constrain',
    fc.record({ viewport, constraints }),
    ({ viewport: from, constraints: { size: pane, minZoom, maxZoom, translateExtent } }) =>
      weigh(kernel.constrain(from, pane, minZoom, maxZoom, translateExtent)),
    // The constructor of XYPanZoom: the zoom is clamped, then d3 constrains.
    ({ viewport: from, constraints: limits }) =>
      theirs(constrainUpstream(upstream.viewportToTransform({ ...from, zoom: clampZoom(from.zoom, limits) }), limits)),
    options,
  );
  differential(
    'viewport.kernel.translateBy',
    fc.record({ viewport, delta, constraints }),
    ({ viewport: from, delta: by, constraints: limits }) => weigh(kernel.translateBy(from, by, limits)),
    ({ viewport: from, delta: by, constraints: limits }) => {
      let reached = from;
      void upstream.panBy({
        delta: by,
        // It is called before the first `await`.
        panZoom: {
          setViewportConstrained: (next: Viewport, pane: CoordinateExtent, translateExtent: CoordinateExtent) => {
            const transform = upstream.constrain(upstream.viewportToTransform(next), pane, translateExtent);
            reached = upstream.transformToViewport(transform);
            return Promise.resolve(transform);
          },
        } as unknown as Parameters<typeof upstream.panBy>[0]['panZoom'],
        transform: [from.x, from.y, from.zoom],
        translateExtent: limits.translateExtent,
        ...limits.size,
      });
      return weigh(reached);
    },
    options,
  );
  differential(
    'viewport.kernel.scaleTo',
    fc.record({ viewport, zoom: arbitraries.zoom(), constraints, point }),
    ({ viewport: from, zoom, constraints: limits, point: at }) => weigh(kernel.scaleTo(from, zoom, limits, at)),
    ({ viewport: from, zoom, constraints: limits, point: at }) => scaleUpstream(from, zoom, limits, at),
    options,
  );
  differential(
    'viewport.kernel.scaleBy',
    fc.record({ viewport, factor, constraints, point }),
    ({ viewport: from, factor: by, constraints: limits, point: at }) => weigh(kernel.scaleBy(from, by, limits, at)),
    ({ viewport: from, factor: by, constraints: limits, point: at }) => scaleUpstream(from, from.zoom * by, limits, at),
    options,
  );
});

const amount = fc.oneof(fc.integer({ min: 0, max: 60 }), fc.double({ min: 0, max: 60, noNaN: true }));
const paddingWithUnit = fc.oneof(
  amount,
  amount.map((value) => `${String(value)}px` as PaddingWithUnit),
  amount.map((value) => `${String(value)}%` as PaddingWithUnit),
);
const padding: fc.Arbitrary<Padding> = fc.oneof(
  paddingWithUnit,
  fc.record(
    {
      top: paddingWithUnit,
      right: paddingWithUnit,
      bottom: paddingWithUnit,
      left: paddingWithUnit,
      x: paddingWithUnit,
      y: paddingWithUnit,
    },
    { requiredKeys: [] },
  ),
);
const maybePadding = fc.option(padding, { nil: undefined });

const lookup = arbitraries.nodes().chain((nodes) =>
  fc.array(arbitraries.position(), { minLength: nodes.length, maxLength: nodes.length }).map(
    (positions) =>
      new Map(
        nodes.map((node, index): [string, InternalNode<NodeBase>] => [
          node.id,
          {
            ...node,
            measured: node.measured ?? {},
            internals: {
              positionAbsolute: positions[index] ?? node.position,
              z: 0,
              userNode: node,
              isParent: false,
            },
          },
        ]),
      ),
  ),
);

describe('fitting against upstream', () => {
  differential(
    'viewport.kernel.getViewportForBounds',
    fc.record({ bounds: arbitraries.rect(), size, constraints, padding: maybePadding }),
    ({ bounds, size: { width, height }, constraints: { minZoom, maxZoom }, padding: space }) =>
      weigh(kernel.getViewportForBounds(bounds, width, height, minZoom, maxZoom, space)),
    ({ bounds, size: { width, height }, constraints: { minZoom, maxZoom }, padding: space }) =>
      weigh(upstream.getViewportForBounds(bounds, width, height, minZoom, maxZoom, space)),
    options,
  );
  differential(
    'viewport.kernel.getViewportForBounds without limits',
    fc.record({ bounds: arbitraries.rect(), size }),
    ({ bounds, size: { width, height } }) => weigh(kernel.getViewportForBounds(bounds, width, height)),
    ({ bounds, size: { width, height } }) => weigh(upstream.getViewportForBounds(bounds, width, height)),
    // A tiny rectangle gives a zoom beyond any limit, and pixels beyond 1e-9: this one must be exact.
    { runs: 500 },
  );
  differential(
    'viewport.kernel.fitViewport',
    fc.record({
      nodes: lookup,
      constraints,
      options: fc.record(
        {
          padding,
          includeHiddenNodes: fc.boolean(),
          minZoom: fc.double({ min: 0.01, max: 1, noNaN: true }),
          maxZoom: fc.double({ min: 1, max: 8, noNaN: true }),
          nodes: fc.array(fc.constantFrom({ id: 'n0' }, { id: 'n1' }, { id: 'n2' }, { id: 'missing' })),
        },
        { requiredKeys: [] },
      ),
    }),
    ({ nodes, constraints: limits, options: fit }) => {
      const reached = kernel.fitViewport(nodes, limits, fit);
      return reached && weigh(reached);
    },
    ({ nodes, constraints: { size: pane, minZoom, maxZoom }, options: fit }) => {
      let reached: Viewport | null = null;
      const panZoom = {
        // It is called before the first `await`.
        setViewport: (next: Viewport) => {
          reached = weigh(next);
          return Promise.resolve(true);
        },
      };
      const params = { nodes, ...pane, panZoom, minZoom, maxZoom };
      // Upstream's own type leaves `nodes` and `includeHiddenNodes` out of the options it reads.
      void upstream.fitViewport(params as unknown as Parameters<typeof upstream.fitViewport>[0], fit);
      return reached;
    },
    options,
  );
  differential(
    'viewport.kernel.fitBounds',
    fc.record({ bounds: arbitraries.rect(), constraints }),
    ({ bounds, constraints: { size: pane, minZoom, maxZoom } }) =>
      weigh(kernel.getViewportForBounds(bounds, pane.width, pane.height, minZoom, maxZoom, defaults.fitViewPadding)),
    ({ bounds, constraints: { size: pane, minZoom, maxZoom } }) =>
      weigh(
        upstream.getViewportForBounds(
          bounds,
          pane.width,
          pane.height,
          minZoom,
          maxZoom,
          upstream.defaultFitViewPadding,
        ),
      ),
    options,
  );
});

describe('auto-pan against upstream', () => {
  const pointer = fc.record({ x: fc.integer({ min: -200, max: 4200 }), y: fc.integer({ min: -200, max: 4200 }) });

  differential(
    'viewport.kernel.calcAutoPan',
    fc.record({
      pointer: fc.oneof(pointer, arbitraries.position()),
      size,
      speed: fc.option(fc.integer({ min: 1, max: 100 }), { nil: undefined }),
      distance: fc.option(fc.integer({ min: 1, max: 200 }), { nil: undefined }),
    }),
    ({ pointer: at, size: pane, speed, distance }) => kernel.calcAutoPan(at, pane, speed, distance),
    ({ pointer: at, size: pane, speed, distance }) => drag.calcAutoPan(at, pane, speed, distance),
    { runs: 500 },
  );
});

describe('transitions against upstream', () => {
  type View = [number, number, number];
  const toView = ({ x, y, zoom }: Viewport): View => [-x / zoom, -y / zoom, 1000 / zoom];

  // 1e-9 relative per component, as the ADR says: a difference of logarithms is a relative one. A centre is
  // measured against the width too: how far it is off matters only next to what is visible.
  const relative = (a: View, b: View, [x, y, width]: kernel.ZoomView): number[] => {
    const visible = Math.max(a[2], b[2]);
    const scale = (index: 0 | 1) => Math.max(visible, Math.abs(a[index]), Math.abs(b[index]));
    return [x / scale(0), y / scale(1), Math.log(width)];
  };

  // A large zoom with hardly a move, or a move over thousands of panes, costs d3 more digits than the
  // tolerance allows: it computes log(sqrt(b * b + 1) - b), with b up to the number below. Ours is tested
  // there in viewport.spec.ts.
  const keepsDigits = ([x0, y0, w0]: View, [x1, y1, w1]: View): boolean => {
    const d1 = Math.hypot(x1 - x0, y1 - y0);
    return (Math.abs(w1 * w1 - w0 * w0) + 4 * d1 * d1) / (4 * Math.min(w0, w1) * d1) < 1e3;
  };
  /** The view space of d3-zoom: around a point, as wide as the longer side of the pane. */
  const viewOf = ({
    size: { width, height },
    point: around,
  }: Pick<Constraints, 'size'> & { point: XYPosition | undefined }) => {
    const { x, y } = around ?? { x: width / 2, y: height / 2 };
    return (at: Viewport): View => [
      ...upstream.viewportToTransform(at).invert([x, y]),
      Math.max(width, height) / at.zoom,
    ];
  };
  const t = fc.double({ min: 0, max: 1, noNaN: true });
  const view = viewport.map(toView);
  const views = fc.record({ from: view, to: view, t });

  differential(
    'viewport.kernel.interpolateZoom',
    views.filter(({ from, to }) => keepsDigits(from, to)),
    ({ from, to, t: at }) => relative(from, to, kernel.interpolateZoom(from, to)(at)),
    ({ from, to, t: at }) => relative(from, to, upstream.interpolateZoom(from, to)(at)),
    options,
  );
  differential(
    'viewport.kernel.interpolateZoom in place',
    fc.record({ from: arbitraries.size(), to: arbitraries.size(), t }),
    ({ from, to, t: at }) => kernel.interpolateZoom([5, 6, from + 1], [5, 6, to + 1])(at),
    ({ from, to, t: at }) => upstream.interpolateZoom([5, 6, from + 1], [5, 6, to + 1])(at),
    options,
  );
  differential(
    'viewport.kernel.interpolateLinear',
    views,
    ({ from, to, t: at }) => relative(from, to, kernel.interpolateLinear(from, to)(at)),
    ({ from, to, t: at }) => relative(from, to, upstream.interpolate(from, to)(at)),
    options,
  );
  differential(
    'viewport.kernel.createViewportTransition',
    fc
      .record({
        from: viewport,
        to: viewport,
        t,
        size,
        point,
        interpolate: fc.constantFrom('smooth' as const, 'linear' as const, undefined),
      })
      .filter((input) => keepsDigits(viewOf(input)(input.from), viewOf(input)(input.to))),
    (input) => {
      const { from, to, size: pane, point: around, interpolate } = input;
      const { at } = kernel.createViewportTransition(from, to, {
        size: pane,
        duration: 200,
        ease: (elapsed) => elapsed,
        interpolate,
        point: around,
      });
      const toOwnView = viewOf(input);
      return relative(toOwnView(from), toOwnView(to), toOwnView(at(input.t * 200)));
    },
    // The schedule of `transform` in d3-zoom, which needs an element, without its way back to a viewport.
    (input) => {
      const toOwnView = viewOf(input);
      const [from, to] = [toOwnView(input.from), toOwnView(input.to)];
      const between =
        input.interpolate === 'linear' ? upstream.interpolate<View>(from, to) : upstream.interpolateZoom(from, to);
      return relative(from, to, between(input.t));
    },
    options,
  );
});
