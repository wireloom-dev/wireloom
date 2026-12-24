import type { Provider } from '@angular/core';
import { FLOW_BEHAVIORS, FLOW_COMMANDS, FLOW_GESTURES } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIn, provideBuiltIns } from '../utils/extensions';
import { resetWithFlow } from '../utils/reset-with-flow';
import { panBy, setViewport, zoomIn, zoomOut, zoomTo } from './commands';
import { DoubleClickZoom, PanePan, Pinch, WheelPan, WheelZoom } from './gestures';
import { PanZoom } from './pan-zoom';

/** The gestures `pane-pan`, `wheel-zoom`, `wheel-pan`, `pinch` and `double-click-zoom` and the commands `viewport.*`, for the scope of a flow. */
export function provideViewportGestures(): Provider[] {
  return [
    PanZoom,
    ...provideBuiltIns(FLOW_GESTURES, PanePan, WheelZoom, WheelPan, Pinch, DoubleClickZoom),
    ...provideBuiltIns(
      FLOW_COMMANDS,
      zoomIn as FlowCommand,
      zoomOut as FlowCommand,
      zoomTo as FlowCommand,
      panBy as FlowCommand,
      setViewport as FlowCommand,
    ),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => () => {
      resetWithFlow(PanZoom, PanZoom);
    }),
  ];
}
