import type { LabelLook } from './appearance';
import type { Theme } from './theme';

/** Where a label is, in flow coordinates. */
export interface LabelBox {
  readonly look: LabelLook;
  /** The left edge of the text and the line it stands on. */
  readonly textX: number;
  readonly textY: number;
  readonly font: string;
  /** The area with the space around the text. */
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** From the middle of the text to the line it stands on, in heights of the font, as in the SVG layer. */
const BASELINE = 0.3;

/** A context ignores a colour that is none and keeps the one of the shape before. The page uses the theme then. */
export function setColor(
  context: CanvasRenderingContext2D,
  style: 'fillStyle' | 'strokeStyle',
  color: string | undefined,
  otherwise: string,
): void {
  context[style] = otherwise;
  if (color !== undefined) context[style] = color;
}

/** Letters where SVG has them. Without it they are moved to whole pixels. Resizing a canvas forgets it. */
export function setFont(context: CanvasRenderingContext2D, font: string): void {
  context.textRendering = 'geometricPrecision';
  context.font = font;
}

/**
 * Measures a label and puts its middle on a point.
 *
 * @param context - what will draw it
 * @param look - the label
 * @param at - the middle
 * @param theme - the fonts
 * @param fontSize - for a label without a size of its own
 */
export function placeLabel(
  context: CanvasRenderingContext2D,
  look: LabelLook,
  at: Readonly<{ x: number; y: number }>,
  theme: Theme,
  fontSize: number,
): LabelBox {
  const size = look.fontSize ?? fontSize;
  const font = `${theme.fontStyle} ${look.fontWeight ?? theme.fontWeight} ${String(size)}px ${theme.fontFamily}`;
  setFont(context, font);
  const metrics = context.measureText(look.text);
  // As the box of an SVG text, which has a letter in it that leans out of its place.
  const width = Math.max(0, metrics.actualBoundingBoxLeft) + Math.max(metrics.width, metrics.actualBoundingBoxRight);
  const height = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
  const [padX, padY] = look.padding;
  const left = at.x - width / 2;
  const top = at.y - height / 2;
  return {
    look,
    font,
    textX: left,
    textY: at.y + BASELINE * size,
    left: left - padX,
    top: top - padY,
    right: left + width + padX,
    bottom: top + height + padY,
  };
}

/** Draws a label over what is there. */
export function drawLabel(context: CanvasRenderingContext2D, label: LabelBox, theme: Theme): void {
  const { look, left, top, right, bottom } = label;
  if (look.background) {
    context.globalAlpha = look.background.opacity;
    setColor(context, 'fillStyle', look.background.color, theme.labelBackground);
    context.beginPath();
    context.roundRect(left, top, right - left, bottom - top, look.radius);
    context.fill();
  }
  context.globalAlpha = 1;
  setColor(context, 'fillStyle', look.color, theme.label);
  setFont(context, label.font);
  context.fillText(look.text, label.textX, label.textY);
}
