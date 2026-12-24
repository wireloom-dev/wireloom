// The numbers of a background pattern, after packages/react/src/additional-components/Background of
// xyflow at 510a0c407862. Nothing here knows about Angular or the DOM.
import { BackgroundVariant, type Viewport } from '@wireloom/kernel';

/** Two numbers: the horizontal one and the vertical one. */
export type Pair = readonly [number, number];

/** What the size of a pattern depends on. */
export interface PatternSettings {
  readonly variant: BackgroundVariant;
  readonly gap: number | Pair;
  /** Nothing, or 0: 1 for dots and lines, 6 for crosses. */
  readonly size: number | undefined;
  readonly offset: number | Pair;
  readonly zoom: number;
}

/** A pattern at one zoom. Panning does not change it. */
export interface PatternGeometry {
  /** The width and height of one cell. */
  readonly cell: Pair;
  /** The width and height of a dot or a cross. */
  readonly mark: number;
  /** The box the lines of a cell are drawn in: the cell, or the box of a cross. */
  readonly dimensions: Pair;
  /** How far the pattern is moved back: the offset and half of its box, so that a mark is centred. */
  readonly shift: Pair;
}

const pair = (value: number | Pair): Pair => (typeof value === 'number' ? [value, value] : value);

/**
 * @param settings - the options of the background and the zoom
 * @returns the pattern, scaled
 */
export function patternGeometry({ variant, gap, size, offset, zoom }: PatternSettings): PatternGeometry {
  const [gapX, gapY] = pair(gap);
  const [offsetX, offsetY] = pair(offset);
  // A gap of 0 would be a pattern without a size.
  const cell: Pair = [gapX * zoom || 1, gapY * zoom || 1];
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- upstream: 0 and NaN are no size either
  const mark = (size || (variant === BackgroundVariant.Cross ? 6 : 1)) * zoom;
  const dimensions: Pair = variant === BackgroundVariant.Cross ? [mark, mark] : cell;
  const shift: Pair = [offsetX * zoom + dimensions[0] / 2, offsetY * zoom + dimensions[1] / 2];
  return { cell, mark, dimensions, shift };
}

/**
 * Where the first cell starts, so that the pattern pans with the flow.
 *
 * @param viewport - the pan of the flow
 * @param cell - the size of one cell
 */
export function patternOrigin({ x, y }: Pick<Viewport, 'x' | 'y'>, cell: Pair): Pair {
  return [x % cell[0], y % cell[1]];
}

/**
 * The `patternTransform` of the pattern. Upstream writes a minus sign in front of the number, which is no
 * number any more for a negative one.
 *
 * @param shift - how far the pattern is moved back
 */
export function patternTranslation([x, y]: Pair): string {
  return `translate(${String(-x)},${String(-y)})`;
}

/**
 * The path of a cell of lines, or of a cross.
 *
 * @param dimensions - the box the two lines cross in the middle of
 */
export function linePath([width, height]: Pair): string {
  return `M${String(width / 2)} 0 V${String(height)} M0 ${String(height / 2)} H${String(width)}`;
}
