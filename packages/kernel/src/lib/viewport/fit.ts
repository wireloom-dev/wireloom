/*
 * The viewport that shows a rectangle, some nodes or a point. Ported from xyflow
 * packages/system/src/utils/general.ts and graph.ts, and from the `setCenter` of
 * packages/react/src/store/index.ts, at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { clamp, getNodeDimensions, getUnionOfRects, nodeToRect, rendererPointToPoint } from '../geometry/index.js';
import {
  defaults,
  type Dimensions,
  type FitViewOptions,
  type InternalNode,
  type NodeBase,
  type Padding,
  type PaddingWithUnit,
  type Rect,
  type Transform,
  type Viewport,
  type XYPosition,
} from '../model/index.js';
import type { ViewportConstraints } from './viewport.js';

type Sides = Readonly<{ top: number; right: number; bottom: number; left: number }>;

/** Whole pixels. A string that is no padding counts as 0, as upstream, which also logs it. */
function toPixels(padding: PaddingWithUnit, paneSide: number): number {
  if (typeof padding === 'number') return Math.floor(padding);
  const value = parseFloat(padding);
  if (Number.isNaN(value)) return 0;
  if (padding.endsWith('px')) return Math.floor(value);
  return padding.endsWith('%') ? Math.floor(paneSide * value * 0.01) : 0;
}

function toSides(padding: Padding, width: number, height: number): Sides {
  const sides = typeof padding === 'object' ? padding : { x: padding, y: padding };
  return {
    top: toPixels(sides.top ?? sides.y ?? 0, height),
    right: toPixels(sides.right ?? sides.x ?? 0, width),
    bottom: toPixels(sides.bottom ?? sides.y ?? 0, height),
    left: toPixels(sides.left ?? sides.x ?? 0, width),
  };
}

/**
 * The viewport that shows a rectangle, centred in the pane and moved as far as the padding asks. With
 * the padding `defaults.fitViewPadding` it is the target of `fitBounds`.
 *
 * @param bounds - the rectangle, in flow coordinates
 * @param width - the width of the pane
 * @param height - the height of the pane
 * @param minZoom - the smallest zoom, 0 by default
 * @param maxZoom - the largest zoom, unlimited by default
 * @param padding - the space to keep free: pixels as a number or a string, a percentage of the pane, or
 *   either per side or axis; none by default
 */
export function getViewportForBounds(
  bounds: Readonly<Rect>,
  width: number,
  height: number,
  minZoom = 0,
  maxZoom = Infinity,
  padding: Padding = 0,
): Viewport {
  const wanted = toSides(padding, width, height);
  const zoom = clamp(
    Math.min(
      (width - (wanted.left + wanted.right)) / bounds.width,
      (height - (wanted.top + wanted.bottom)) / bounds.height,
    ),
    minZoom,
    maxZoom,
  );
  const { x, y } = getViewportForCenter({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }, zoom, {
    width,
    height,
  });

  // Centred, a side with a larger padding than its opposite can have too little of it: move by the rest.
  const transform: Transform = [x, y, zoom];
  const start = rendererPointToPoint(bounds, transform);
  const end = rendererPointToPoint({ x: bounds.x + bounds.width, y: bounds.y + bounds.height }, transform);
  const missing = (free: number, side: keyof Sides) => Math.min(Math.floor(free) - wanted[side], 0);
  return {
    x: x - missing(start.x, 'left') + missing(width - end.x, 'right'),
    y: y - missing(start.y, 'top') + missing(height - end.y, 'bottom'),
    zoom,
  };
}

/**
 * The viewport that shows nodes: the target of `fitView`. Hidden nodes and nodes without a measured
 * size are left out; with `includeHiddenNodes` any known size is enough.
 *
 * @param nodes - the nodes by id
 * @param constraints - the size of the pane and the zoom limits
 * @param options - which nodes, the padding (`defaults.fitViewPadding` when missing) and zoom limits that
 *   win over those of `constraints`
 * @returns the viewport, or `null` when no node can be shown and the viewport stays as it is
 * @example
 * ```ts
 * const target = fitViewport(nodeLookup, { size, minZoom: 0.5, maxZoom: 2 }, { padding: '10%' });
 * ```
 */
export function fitViewport(
  nodes: ReadonlyMap<string, InternalNode<NodeBase>>,
  constraints: Omit<ViewportConstraints, 'translateExtent'>,
  options: Pick<FitViewOptions<NodeBase>, 'nodes' | 'includeHiddenNodes' | 'padding' | 'minZoom' | 'maxZoom'> = {},
): Viewport | null {
  const wanted = options.nodes && new Set(options.nodes.map((node) => node.id));
  const canShow = (node: InternalNode<NodeBase>): boolean => {
    const { width, height } = options.includeHiddenNodes ? getNodeDimensions(node) : node.measured;
    return !!width && !!height && !(node.hidden && !options.includeHiddenNodes);
  };
  function* rects(): Generator<Rect> {
    for (const node of nodes.values()) {
      if (canShow(node) && (!wanted || wanted.has(node.id))) yield nodeToRect(node);
    }
  }

  const bounds = getUnionOfRects(rects());
  return (
    bounds &&
    getViewportForBounds(
      bounds,
      constraints.size.width,
      constraints.size.height,
      options.minZoom ?? constraints.minZoom,
      options.maxZoom ?? constraints.maxZoom,
      options.padding ?? defaults.fitViewPadding,
    )
  );
}

/**
 * The viewport with a flow position in the centre of the pane: the target of `setCenter`, which uses
 * the largest zoom when it is given none. As upstream, no limit is applied.
 *
 * @param point - the position in the flow
 * @param zoom - the zoom
 * @param size - the size of the pane
 */
export function getViewportForCenter(point: Readonly<XYPosition>, zoom: number, size: Readonly<Dimensions>): Viewport {
  return { x: size.width / 2 - point.x * zoom, y: size.height / 2 - point.y * zoom, zoom };
}
