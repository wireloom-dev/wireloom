import { DestroyRef, inject, type Provider } from '@angular/core';
import { FLOW_BEHAVIORS, FLOW_COMMANDS, FLOW_GESTURES } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { panBy, setViewport, zoomIn, zoomOut, zoomTo } from './commands';
import { DoubleClickZoom, PanePan, Pinch, WheelPan, WheelZoom } from './gestures';
import { PanZoom } from './pan-zoom';

/** The gestures `pane-pan`, `wheel-zoom`, `wheel-pan`, `pinch` and `double-click-zoom` and the commands `viewport.*`, for the scope of a flow. */
export function provideViewportGestures(): Provider[] {
  return [
    PanZoom,
    ...[PanePan, WheelZoom, WheelPan, Pinch, DoubleClickZoom].flatMap((gesture) =>
      provideBuiltIn(FLOW_GESTURES, () => gesture),
    ),
    ...[zoomIn, zoomOut, zoomTo, panBy, setViewport].flatMap((command) =>
      provideBuiltIn(FLOW_COMMANDS, () => command as FlowCommand),
    ),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => () => {
      const panZoom = inject(PanZoom);
      inject(DestroyRef).onDestroy(() => {
        panZoom.reset();
      });
    }),
  ];
}
