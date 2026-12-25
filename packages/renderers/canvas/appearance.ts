import {
  createMarkerIds,
  describeMarker,
  type Edge,
  type EdgeMarkerType,
  type StyleDeclarations,
} from '@wireloom/kernel';

/** A marker as a canvas draws it. The points are in the coordinates of its view box, the end of the edge is the origin. */
export interface MarkerLook {
  /** Its corners. */
  readonly points: readonly Readonly<{ x: number; y: number }>[];
  /** Whether it is a closed shape with a colour in it, and not a line. */
  readonly filled: boolean;
  /** `undefined` for the colour of the theme. */
  readonly color: string | undefined;
  /** From the coordinates of the view box to the ones of the flow, or to multiples of the width of the line. */
  readonly scale: number;
  /** Whether it is larger on a wider line. */
  readonly scalesWithLine: boolean;
  /** The angle in degrees, or `undefined` to follow the line. */
  readonly angle: number | undefined;
  /** Whether the marker at the start looks back. */
  readonly reversed: boolean;
  /** The width of its own line, in the coordinates of the view box. */
  readonly strokeWidth: number;
}

/** The label of an edge. `undefined` stands for the value of the theme. */
export interface LabelLook {
  readonly text: string;
  readonly color: string | undefined;
  /** `undefined` for the size of the layer. */
  readonly fontSize: number | undefined;
  readonly fontWeight: string | undefined;
  readonly background: { readonly color: string | undefined; readonly opacity: number } | undefined;
  readonly padding: readonly [number, number];
  readonly radius: number;
}

/** What an edge looks like, apart from its geometry. `undefined` stands for the value of the theme. */
export interface Appearance {
  /** Edges with the same key share a stroke. */
  readonly key: string;
  /** The colour of the line. */
  readonly stroke: string | undefined;
  /** The width of the line. */
  readonly width: number | undefined;
  /** From 0 to 1, for the line, the markers and the label. */
  readonly opacity: number;
  /** The lengths of dashes and gaps in turn. Empty for a line without any. */
  readonly dash: readonly number[];
  /** Whether the dashes move. */
  readonly animated: boolean;
  /** Whether it has the look of a selected edge. */
  readonly selected: boolean;
  /** The marker at the source. */
  readonly start: MarkerLook | undefined;
  /** The marker at the target. */
  readonly end: MarkerLook | undefined;
  /** The label, if it has one. */
  readonly label: LabelLook | undefined;
}

/** A colour that means the same on a canvas: no variable, no function of the page and no keyword that inherits. */
const COLOR = /^(#\w+|[a-z]+\([\d\s.,/%+-]*\)|[a-z]+)$/i;
const KEYWORDS = /^(none|inherit|initial|unset|revert|currentcolor|context-(fill|stroke))$/i;
const PIXELS = /^\+?(\d+\.?\d*|\.\d+)(px)?$/;

/** Thrown for a value that only the page can resolve. Never leaves this file. */
class OnlyInThePage extends Error {}

function color(value: unknown): string {
  if (typeof value !== 'string' || !COLOR.test(value) || KEYWORDS.test(value)) throw new OnlyInThePage();
  return value;
}

function pixels(value: unknown): number {
  const text = String(value).trim();
  if (!PIXELS.test(text)) throw new OnlyInThePage();
  return Number.parseFloat(text);
}

function dashes(value: unknown): readonly number[] {
  if (value === 'none') return [];
  const lengths = String(value)
    .trim()
    .split(/[\s,]+/)
    .map(pixels);
  return lengths.some(Boolean) ? lengths : [];
}

/** Reads the declarations that are known. Another one, or a string of CSS, is for the page. */
function declarations<Name extends string>(
  style: StyleDeclarations | undefined,
  known: Readonly<Record<Name, (value: unknown) => unknown>>,
): Partial<Record<Name, unknown>> {
  if (style === undefined) return {};
  if (typeof style === 'string') throw new OnlyInThePage();
  const found: Partial<Record<Name, unknown>> = {};
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null) continue;
    const name = key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    if (!Object.hasOwn(known, name)) throw new OnlyInThePage();
    found[name as Name] = known[name as Name](value);
  }
  return found;
}

const number = (value: unknown): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new OnlyInThePage();
  return parsed;
};
const weight = (value: unknown): string => {
  if (!/^(\d+|bold|normal)$/.test(String(value))) throw new OnlyInThePage();
  return String(value);
};
/** A rectangle does not use the property, and examples of upstream set it there. */
const ignored = (): undefined => undefined;

const lineStyle = { stroke: color, strokeWidth: pixels, strokeDasharray: dashes, opacity: number };
const textStyle = { fill: color, fontSize: pixels, fontWeight: weight };
const backgroundStyle = { fill: color, fillOpacity: number, opacity: number, color: ignored };

function markerLook(marker: EdgeMarkerType | undefined, defaultColor: string | null): MarkerLook | undefined {
  if (!marker) return undefined;
  // The name of a marker the application has in its page.
  if (typeof marker === 'string') throw new OnlyInThePage();
  // The kernel knows which colour a marker without one has.
  const [filled] = createMarkerIds([{ id: '', source: '', target: '', markerEnd: marker }], { defaultColor });
  const shape = filled && describeMarker(filled);
  // As SVG, which has no marker of an unknown type. The kit reports it.
  if (!shape) return undefined;
  const { points, width, height, viewBox, markerUnits, orient, strokeWidth } = shape;
  const follows = orient === 'auto' || orient === 'auto-start-reverse';
  return {
    points,
    filled: shape.filled,
    color: shape.color === null ? undefined : color(shape.color),
    scale: Math.min(number(width) / viewBox.width, number(height) / viewBox.height),
    scalesWithLine: markerUnits !== 'userSpaceOnUse',
    angle: follows ? undefined : number(orient),
    reversed: orient === 'auto-start-reverse',
    strokeWidth: number(strokeWidth),
  };
}

function labelLook(edge: Edge): LabelLook | undefined {
  if (!edge.label) return undefined;
  const text = declarations(edge.labelStyle, textStyle);
  const background = declarations(edge.labelBgStyle, backgroundStyle);
  return {
    text: String(edge.label),
    color: text.fill as string | undefined,
    fontSize: text.fontSize as number | undefined,
    fontWeight: text.fontWeight as string | undefined,
    background:
      edge.labelShowBg === false
        ? undefined
        : {
            color: background.fill as string | undefined,
            opacity: ((background.fillOpacity ?? 1) as number) * ((background.opacity ?? 1) as number),
          },
    padding: edge.labelBgPadding ?? [2, 4],
    radius: edge.labelBgBorderRadius ?? 2,
  };
}

/** The dashes of an animated edge, as in the stylesheet. */
const ANIMATED_DASH: readonly number[] = [5];
const SOLID: readonly number[] = [];

function read(edge: Edge, defaultMarkerColor: string | null): Appearance {
  const { stroke, strokeWidth, strokeDasharray, opacity } = declarations(edge.style, lineStyle);
  const animated = edge.animated === true;
  const selected = edge.selected === true;
  const start = markerLook(edge.markerStart, defaultMarkerColor);
  const end = markerLook(edge.markerEnd, defaultMarkerColor);
  // The page fades a line and its markers together. On a canvas the marker would show the line below it.
  if (opacity !== undefined && opacity !== 1 && (start || end)) throw new OnlyInThePage();
  const look = {
    stroke: stroke as string | undefined,
    width: strokeWidth as number | undefined,
    opacity: Math.min(1, Math.max(0, (opacity as number | undefined) ?? 1)),
    dash: (strokeDasharray as readonly number[] | undefined) ?? (animated ? ANIMATED_DASH : SOLID),
    animated,
    selected,
  };
  return { key: Object.values(look).join(), ...look, start, end, label: labelLook(edge) };
}

/** What was read, for each edge. An edge never changes; one that is written is another object. */
const known = new WeakMap<Edge, { readonly defaultMarkerColor: string | null; readonly look: Appearance | null }>();

/**
 * What an edge looks like, when a canvas can draw exactly that. `null` for everything that only the page knows:
 * classes and attributes, CSS that is a string or that refers to something, a marker given by its name.
 *
 * @param edge - the edge with the default options
 * @param defaultMarkerColor - the option of the flow
 */
export function appearanceOf(edge: Edge, defaultMarkerColor: string | null): Appearance | null {
  const before = known.get(edge);
  if (before?.defaultMarkerColor === defaultMarkerColor) return before.look;
  let look: Appearance | null = null;
  if (!edge.class && !edge.className && !edge.domAttributes) {
    try {
      look = read(edge, defaultMarkerColor);
    } catch (error) {
      if (!(error instanceof OnlyInThePage)) throw error;
    }
  }
  known.set(edge, { defaultMarkerColor, look });
  return look;
}
