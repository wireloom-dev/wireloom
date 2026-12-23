/*
 * Wheel input as numbers. Ported from xyflow packages/system/src/xypanzoom/utils.ts and
 * eventhandler.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0. The step of the zoom is the one of
 * d3-zoom 3.0.1 (src/zoom.js), ISC, (c) Mike Bostock; see NOTICE.
 */
import { defaults, PanOnScrollMode, type WheelSample, type XYPosition } from '../model/index.js';

// The delta modes of a wheel event.
const LINES = 1;
const PAGES = 2;

/**
 * The movement of a wheel as an exponent of 2: positive zooms in.
 *
 * @param sample - the wheel sample
 * @param isMac - whether the platform is macOS, which reports a pinch as a wheel with the control key
 */
export function wheelDelta(sample: Pick<WheelSample, 'deltaY' | 'deltaMode' | 'modifiers'>, isMac: boolean): number {
  const [perPixel, perLine, perPage] = defaults.wheelZoomFactors;
  const unit = sample.deltaMode === LINES ? perLine : sample.deltaMode === PAGES ? perPage : perPixel;
  const pinch = isMac && sample.modifiers.control ? defaults.macPinchZoomFactor : 1;
  return -sample.deltaY * unit * pinch;
}

/**
 * The factor a wheel sample multiplies the zoom by. See {@link wheelDelta}.
 *
 * @param sample - the wheel sample
 * @param isMac - whether the platform is macOS
 */
export function wheelZoomFactor(
  sample: Pick<WheelSample, 'deltaY' | 'deltaMode' | 'modifiers'>,
  isMac: boolean,
): number {
  return 2 ** wheelDelta(sample, isMac);
}

/**
 * How far a wheel sample scrolls, for pan on scroll: screen pixels, before `panOnScrollSpeed`. The
 * viewport moves the other way. Outside macOS the shift key turns a vertical wheel into a horizontal
 * one, unless the mode is vertical.
 *
 * @param sample - the wheel sample
 * @param mode - the directions in which scrolling pans
 * @param isMac - whether the platform is macOS, which turns the wheel itself
 */
export function wheelPanDelta(
  sample: Pick<WheelSample, 'deltaX' | 'deltaY' | 'deltaMode' | 'modifiers'>,
  mode: PanOnScrollMode,
  isMac: boolean,
): XYPosition {
  const unit = sample.deltaMode === LINES ? defaults.wheelLineHeight : 1;
  if (!isMac && sample.modifiers.shift && mode !== PanOnScrollMode.Vertical) {
    return { x: sample.deltaY * unit, y: 0 };
  }
  return {
    x: mode === PanOnScrollMode.Vertical ? 0 : sample.deltaX * unit,
    y: mode === PanOnScrollMode.Horizontal ? 0 : sample.deltaY * unit,
  };
}
