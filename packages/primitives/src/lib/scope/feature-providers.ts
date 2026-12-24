import type { Provider } from '@angular/core';
import { provideA11y } from '../a11y/provide';
import { provideInstance } from '../api/provide';
import { provideClock } from '../clock/provide';
import { provideConnection } from '../connection/provide';
import { provideDeclarative } from '../declarative/provide';
import { provideDeletion } from '../deletion/provide';
import { provideDiagnostics } from '../diagnostics/provide';
import { provideDrag } from '../drag/provide';
import { provideEdgeLayer } from '../edge/provide';
import { provideFitView } from '../fit-view/provide';
import { provideHandles } from '../handle/provide';
import { provideInput } from '../input/provide';
import { provideIntersections } from '../intersections/provide';
import { provideKeyboard } from '../keyboard/provide';
import { provideMeasure } from '../measure/provide';
import { provideNodeEvents } from '../node/provide';
import { providePaneEvents } from '../pane/provide';
import { providePortals } from '../portal/provide';
import { provideReconnect } from '../reconnect/provide';
import { provideResize } from '../resize/provide';
import { provideSelection } from '../selection/provide';
import { provideSpatial } from '../spatial/provide';
import { provideCommands } from '../state/commands/provide';
import { provideEdges } from '../state/edges/provide';
import { provideEvents } from '../state/events/provide';
import { provideNodes } from '../state/nodes/provide';
import { provideOptions } from '../state/options/provide';
import { provideTransactions } from '../state/transactions/provide';
import { provideViewport } from '../state/viewport/provide';
import { provideTools } from '../tools/provide';
import { provideViewportGestures } from '../viewport/provide';

/**
 * What every feature adds to a flow. A feature registers its service, its gestures and commands
 * (`provideBuiltIn(FLOW_GESTURES, …)`) and code that starts with the flow
 * (`provideBuiltIn(FLOW_BEHAVIORS, …)`) in the `provide.ts` of its own directory, so this list
 * does not change.
 */
export function provideFeatures(): Provider[] {
  return [
    provideOptions(),
    provideEvents(),
    provideTransactions(),
    provideDiagnostics(),
    provideClock(),
    provideInput(),
    provideNodes(),
    provideEdges(),
    provideViewport(),
    provideMeasure(),
    provideSpatial(),
    provideCommands(),
    provideKeyboard(),
    provideViewportGestures(),
    // Before the outputs of nodes and edges: a click selects, and then it is told, as upstream.
    provideSelection(),
    provideNodeEvents(),
    providePaneEvents(),
    provideEdgeLayer(),
    provideHandles(),
    providePortals(),
    provideDrag(),
    provideConnection(),
    provideReconnect(),
    provideResize(),
    provideDeletion(),
    provideA11y(),
    provideFitView(),
    provideIntersections(),
    provideDeclarative(),
    provideTools(),
    provideInstance(),
  ];
}
