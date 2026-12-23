/*
 * Marker ids and marker shapes. Ported from xyflow packages/system/src/utils/marker.ts and from
 * packages/react/src/container/EdgeRenderer (MarkerDefinitions.tsx, MarkerSymbols.tsx) at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import {
  defaults,
  MarkerType,
  type EdgeBase,
  type EdgeMarker,
  type EdgeMarkerType,
  type MarkerProps,
  type Rect,
  type XYPosition,
} from '../model/index.js';

/** What a renderer draws for a marker, with every default filled in. */
export type MarkerDescription = Readonly<{
  /**
   * The vertices of the outline, in the coordinates of `viewBox`. The end of the edge is at the
   * origin and the edge arrives from the left. The last vertex of a filled shape is its first one.
   */
  points: readonly Readonly<XYPosition>[];
  /** Whether the outline is filled with `color` too. */
  filled: boolean;
  /** The area that is scaled to `width` by `height`. */
  viewBox: Readonly<Rect>;
  width: number;
  height: number;
  /** `strokeWidth`: width and height are multiples of the stroke width of the edge. `userSpaceOnUse`: they are not. */
  markerUnits: string;
  /** `auto-start-reverse`, `auto` or an angle, as the SVG attribute. */
  orient: string;
  /** The width of the outline, in the coordinates of `viewBox`. Caps and joins are round. */
  strokeWidth: number;
  /** The colour of the outline; `none` when the marker has none, `null` to leave it to the theme. */
  color: string | null;
}>;

const viewBox: Readonly<Rect> = { x: -10, y: -10, width: 20, height: 20 };
const arrow: readonly Readonly<XYPosition>[] = [
  { x: -5, y: -4 },
  { x: 0, y: 0 },
  { x: -5, y: 4 },
];

const shapes: Readonly<Record<MarkerType, Pick<MarkerDescription, 'points' | 'filled'>>> = {
  [MarkerType.Arrow]: { points: arrow, filled: false },
  [MarkerType.ArrowClosed]: { points: [...arrow, { x: -5, y: -4 }], filled: true },
};

/**
 * The id a marker is referenced by: the name of a custom marker, or the sorted fields of a
 * configuration, so that equal configurations share one marker.
 *
 * @param marker - the marker of one end of an edge
 * @param id - the id of the flow, which keeps the markers of two flows on a page apart
 * @returns the id, empty without a marker
 */
export function getMarkerId(marker: EdgeMarkerType | undefined, id?: string | null): string {
  if (!marker) return '';
  if (typeof marker === 'string') return marker;
  const fields = Object.entries(marker).map(([key, value]) => ({ key, text: `${key}=${String(value)}` }));
  // The keys of one object are distinct; upstream sorts by code unit, not by locale.
  fields.sort((a, b) => (a.key < b.key ? -1 : 1));
  return `${id ? `${id}__` : ''}${fields.map((field) => field.text).join('&')}`;
}

/**
 * The distinct marker configurations of a list of edges, sorted by id. Custom markers, which are
 * given by name, are not among them.
 *
 * @param edges - the edges
 * @param options - the id of the flow, and the colour and the markers for edges that have none
 */
export function createMarkerIds(
  edges: readonly EdgeBase[],
  options: {
    id?: string | null;
    defaultColor?: string | null;
    defaultMarkerStart?: EdgeMarkerType;
    defaultMarkerEnd?: EdgeMarkerType;
  },
): MarkerProps[] {
  const markers = new Map<string, MarkerProps>();
  for (const edge of edges) {
    for (const marker of [
      orDefault(edge.markerStart, options.defaultMarkerStart),
      orDefault(edge.markerEnd, options.defaultMarkerEnd),
    ]) {
      if (!marker || typeof marker === 'string') continue;
      const id = getMarkerId(marker, options.id);
      if (!markers.has(id)) markers.set(id, { id, ...colorOf(marker, options.defaultColor), ...marker });
    }
  }
  return [...markers.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** An empty string counts as not given. */
const orDefault = <Value>(value: Value | undefined, fallback: Value | undefined): Value | undefined =>
  value === '' ? fallback : (value ?? fallback);

function colorOf(marker: EdgeMarker, defaultColor: string | null | undefined): Pick<EdgeMarker, 'color'> {
  const color = orDefault(marker.color, defaultColor);
  return color === undefined ? {} : { color };
}

/**
 * What to draw for a marker, as plain data: an SVG layer writes a `marker` element from it, a canvas
 * layer a path.
 *
 * @param marker - the configuration
 * @returns the description, or `null` when the type is not a built-in one; report error 009 then
 * @example
 * ```ts
 * const points = describeMarker(marker)?.points.map(({ x, y }) => `${x},${y}`).join(' ');
 * ```
 */
export function describeMarker(marker: EdgeMarker): MarkerDescription | null {
  if (!Object.hasOwn(shapes, marker.type)) return null;
  const {
    color = 'none',
    width = defaults.markerSize,
    height = defaults.markerSize,
    markerUnits = defaults.markerUnits,
    orient = defaults.markerOrient,
    strokeWidth = defaults.markerStrokeWidth,
  } = marker;
  return {
    ...shapes[marker.type],
    viewBox,
    width,
    height,
    markerUnits,
    orient,
    strokeWidth,
    color: color === '' ? null : color,
  };
}
