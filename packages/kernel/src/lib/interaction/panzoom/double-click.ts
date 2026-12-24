/*
 * Double click and double tap. Adapted from d3-zoom 3.0.1 (src/zoom.js), ISC, (c) Mike Bostock; see
 * NOTICE.
 */
import { defaults } from '../../model/index.js';
import { scaleBy } from '../../viewport/index.js';
import { canPanZoom } from './gate.js';
import { preventDefault, targetOf, type Context, type PanZoomDoubleClick, type PanZoomEffect } from './state.js';

const { doubleClickZoomFactor: factor, doubleClickZoomDuration: duration } = defaults;

/** The request for the transition, or `null` when the rules refuse. */
export function doubleClick(sample: PanZoomDoubleClick, context: Context): PanZoomEffect[] | null {
  const { viewport, geometry, options } = context;
  const { container: point, modifiers } = sample;
  const input = { type: 'doubleClick', button: 0, control: modifiers.control, touches: 0 } as const;
  if (canPanZoom(input, targetOf(sample.target), options, options) !== 'accept') return null;
  const to = scaleBy(viewport, modifiers.shift ? 1 / factor : factor, { ...options, ...geometry }, point);
  return [preventDefault, { type: 'viewport', viewport: to, duration, point }];
}
